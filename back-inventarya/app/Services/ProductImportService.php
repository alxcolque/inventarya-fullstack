<?php

namespace App\Services;

use App\Http\Controllers\CategoryController;
use App\Models\Brand;
use App\Models\BusinessTypeField;
use App\Models\Category;
use App\Models\InventoryWarehouse;
use App\Models\Location;
use App\Models\Product;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Shared\Date as ExcelDate;

class ProductImportService
{
    public function __construct(
        protected ProductAttributeService $attributeService,
        protected ProductSpreadsheetService $spreadsheetService
    ) {}

    /**
     * Importar productos desde un archivo Excel/CSV con soporte dinámico según el tipo de negocio.
     */
    public function import(Request $request): JsonResponse
    {
        // 1. Validación del archivo
        $validator = Validator::make($request->all(), [
            'file' => [
                'required',
                'file',
                'max:5120',
                function ($attribute, $value, $fail) {
                    $ext = strtolower($value->getClientOriginalExtension());
                    if (!in_array($ext, ['xlsx', 'xls', 'csv'])) {
                        $fail('El archivo debe ser un formato válido de Excel (.xlsx, .xls) o CSV (.csv).');
                    }
                },
            ],
        ], [
            'file.required' => 'Debes adjuntar un archivo para importar.',
            'file.file' => 'El archivo subido no es válido.',
            'file.max' => 'El archivo no debe superar 5MB de tamaño.',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $file = $request->file('file');
        $realPath = $file->getRealPath();

        try {
            $spreadsheet = IOFactory::load($realPath);
            $sheet = $spreadsheet->getActiveSheet();
            $highestRow = $sheet->getHighestDataRow();
            $highestCol = $sheet->getHighestDataColumn();
            $highestColIdx = Coordinate::columnIndexFromString($highestCol);

            if ($highestRow < 2) {
                return response()->json([
                    'message' => 'El archivo no contiene filas de datos. Usa la plantilla oficial.',
                ], 422);
            }

            // 2. Obtener contrato dinámico del tenant
            $contract = $this->attributeService->contractForCurrentTenant();
            $activeDynamicFields = $contract['fields'] ?? [];
            $dynamicFieldsByKey = [];
            foreach ($activeDynamicFields as $field) {
                $dynamicFieldsByKey[$field['key']] = $field;
            }

            // 3. Detectar si el archivo contiene fila 2 de metadatos técnicos (generada por nuestra plantilla)
            $isMetadataTemplate = false;
            if ($highestRow >= 2) {
                for ($col = 1; $col <= $highestColIdx; $col++) {
                    $val = trim((string) $sheet->getCell([$col, 2])->getValue());
                    if (str_starts_with($val, '__base:') || str_starts_with($val, 'key:')) {
                        $isMetadataTemplate = true;
                        break;
                    }
                }
            }

            $baseColMap = [];
            $dynColMap = [];

            if ($isMetadataTemplate) {
                $dataStartRow = 3;
                for ($col = 1; $col <= $highestColIdx; $col++) {
                    $meta = trim((string) $sheet->getCell([$col, 2])->getValue());
                    if (str_starts_with($meta, '__base:')) {
                        $baseKey = substr($meta, 7);
                        $baseColMap[$baseKey] = $col;
                    } elseif (str_starts_with($meta, 'key:')) {
                        $dynKey = substr($meta, 4);
                        if (isset($dynamicFieldsByKey[$dynKey])) {
                            $dynColMap[$dynKey] = $col;
                        }
                    }
                }
            } else {
                $dataStartRow = 2;
                // Mapear encabezados de Fila 1 usando alias base y claves dinámicas
                $dynAliases = [];
                foreach ($dynamicFieldsByKey as $key => $df) {
                    $normKey = $this->normalizeString($key);
                    $normLabel = $this->normalizeString($df['label']);
                    $dynAliases[$normKey] = $key;
                    $dynAliases[$normLabel] = $key;
                }

                for ($col = 1; $col <= $highestColIdx; $col++) {
                    $rawHeader = trim((string) $sheet->getCell([$col, 1])->getValue());
                    $normalized = $this->normalizeString($rawHeader);

                    if (isset(ProductSpreadsheetService::BASE_ALIASES[$normalized])) {
                        $baseKey = ProductSpreadsheetService::BASE_ALIASES[$normalized];
                        $baseColMap[$baseKey] = $col;
                    } elseif (isset($dynAliases[$normalized])) {
                        $dynKey = $dynAliases[$normalized];
                        $dynColMap[$dynKey] = $col;
                    }
                }
            }

            // La columna «Nombre» es estrictamente obligatoria
            if (!isset($baseColMap['name'])) {
                return response()->json([
                    'message' => 'El archivo no contiene la columna obligatoria "Nombre". Descarga la plantilla oficial.',
                ], 422);
            }

            // 4. Cargar en memoria productos existentes para evaluar duplicados eficientemente
            $existingDbProducts = Product::select('id', 'name', 'slug', 'sku', 'category_id', 'brand_id')
                ->with(['inventoryWarehouses:id,product_id,unit'])
                ->get();

            $productsByExactKey = [];
            $productsByNameCat = [];

            foreach ($existingDbProducts as $p) {
                $nUpper = mb_strtoupper(trim($p->name), 'UTF-8');
                $cId = (string) $p->category_id;
                $bId = (string) ($p->brand_id ?? 0);
                $exactKey = $nUpper . '|' . $cId . '|' . $bId;

                $unitsMap = [];
                foreach ($p->inventoryWarehouses as $iw) {
                    if (!empty($iw->unit)) {
                        $unitsMap[mb_strtoupper(trim($iw->unit), 'UTF-8')] = true;
                    }
                }

                $entry = [
                    'id' => $p->id,
                    'name' => $p->name,
                    'slug' => $p->slug,
                    'sku' => $p->sku,
                    'category_id' => $p->category_id,
                    'brand_id' => $p->brand_id,
                    'units' => $unitsMap,
                ];

                $productsByExactKey[$exactKey] = $entry;
                $nameCatKey = $nUpper . '|' . $cId;
                $productsByNameCat[$nameCatKey][] = $entry;
            }

            // Caché de Categorías
            $allCategories = Category::all(['id', 'name', 'parent_id']);
            $catById = $allCategories->keyBy('id');

            $getCatPath = function (string $id) use (&$catById, &$getCatPath): string {
                $cat = $catById[$id] ?? null;
                if (!$cat) return '';
                if (!$cat->parent_id) return mb_strtoupper(trim($cat->name), 'UTF-8');
                $parentPath = $getCatPath((string) $cat->parent_id);
                return $parentPath . ',' . mb_strtoupper(trim($cat->name), 'UTF-8');
            };

            $categoryPathCache = [];
            foreach ($allCategories as $cat) {
                $path = $getCatPath((string) $cat->id);
                $categoryPathCache[$path] = (string) $cat->id;
            }

            $resolveCategoryPath = function (string $rawCat) use (
                &$categoryPathCache,
                &$catById
            ): string {
                $cleanCat = preg_replace('/\s+/', ' ', trim($rawCat));
                $segments = array_map(
                    fn($s) => preg_replace('/\s+/', ' ', trim($s)),
                    explode(',', $cleanCat)
                );
                $segments = array_filter($segments, fn($s) => $s !== '');

                if (empty($segments)) {
                    $segments = ['VARIOS'];
                }

                $parentId = null;
                $accumulatedPath = '';

                foreach ($segments as $segment) {
                    $segUpper = mb_strtoupper($segment, 'UTF-8');
                    $currentPath = $accumulatedPath === '' ? $segUpper : $accumulatedPath . ',' . $segUpper;

                    if (isset($categoryPathCache[$currentPath])) {
                        $parentId = $categoryPathCache[$currentPath];
                        $accumulatedPath = $currentPath;
                        continue;
                    }

                    $catSlug = Str::slug($segment);
                    if (empty($catSlug)) {
                        $catSlug = 'cat-' . time() . '-' . rand(10, 99);
                    }
                    $baseSlug = $catSlug;
                    $counter = 1;
                    while (Category::where('slug', $catSlug)->exists()) {
                        $catSlug = "{$baseSlug}-{$counter}";
                        $counter++;
                    }

                    $newCat = Category::create([
                        'name' => $segment,
                        'slug' => $catSlug,
                        'color' => CategoryController::randomLightColor(),
                        'parent_id' => $parentId,
                    ]);

                    $categoryPathCache[$currentPath] = (string) $newCat->id;
                    $catById[$newCat->id] = $newCat;
                    $parentId = (string) $newCat->id;
                    $accumulatedPath = $currentPath;
                }

                return $parentId;
            };

            // Caché de Marcas
            $brandCache = [];
            foreach (Brand::all(['id', 'name']) as $brand) {
                $brandCache[mb_strtoupper(trim($brand->name), 'UTF-8')] = (string) $brand->id;
            }

            $importedCount = 0;
            $notImportedCount = 0;
            $errors = [];
            $importedList = [];

            $defaultLocation = Location::first();

            // 5. Iterar cada fila de datos
            for ($row = $dataStartRow; $row <= $highestRow; $row++) {
                $rawName = (string) $sheet->getCell([$baseColMap['name'], $row])->getValue();
                $name = preg_replace('/\s+/', ' ', trim($rawName));

                // Fila vacía
                if ($name === '') {
                    $hasAnyData = false;
                    for ($c = 1; $c <= min($highestColIdx, 7); $c++) {
                        if (trim((string) $sheet->getCell([$c, $row])->getValue()) !== '') {
                            $hasAnyData = true;
                            break;
                        }
                    }
                    if (!$hasAnyData) {
                        continue;
                    }

                    $notImportedCount++;
                    $errors[] = [
                        'fila' => $row,
                        'nombre' => '(Vacío)',
                        'motivo' => 'Fila omitida: la celda de Nombre está vacía.',
                    ];
                    continue;
                }

                if (mb_strlen($name, 'UTF-8') > 255) {
                    $notImportedCount++;
                    $errors[] = [
                        'fila' => $row,
                        'nombre' => mb_substr($name, 0, 40) . '...',
                        'motivo' => 'El nombre excede los 255 caracteres permitidos.',
                    ];
                    continue;
                }

                // Categoría
                $rawCat = isset($baseColMap['category'])
                    ? (string) $sheet->getCell([$baseColMap['category'], $row])->getValue()
                    : '';
                $cleanCat = preg_replace('/\s+/', ' ', trim($rawCat));
                $catToUse = ($cleanCat !== '') ? $cleanCat : 'VARIOS';
                $categoryId = $resolveCategoryPath($catToUse);

                // Marca
                $rawBrand = isset($baseColMap['brand'])
                    ? (string) $sheet->getCell([$baseColMap['brand'], $row])->getValue()
                    : '';
                $cleanBrand = preg_replace('/\s+/', ' ', trim($rawBrand));
                $brandToUse = ($cleanBrand !== '') ? $cleanBrand : 'DESCONOCIDO';
                $brandUpper = mb_strtoupper($brandToUse, 'UTF-8');

                if (isset($brandCache[$brandUpper])) {
                    $brandId = $brandCache[$brandUpper];
                } else {
                    $bSlug = Str::slug($brandToUse);
                    if (empty($bSlug)) {
                        $bSlug = 'brand-' . time() . '-' . rand(10, 99);
                    }
                    $baseSlug = $bSlug;
                    $counter = 1;
                    while (Brand::where('slug', $bSlug)->exists()) {
                        $bSlug = "{$baseSlug}-{$counter}";
                        $counter++;
                    }
                    $newBrand = Brand::create([
                        'name' => $brandToUse,
                        'slug' => $bSlug,
                    ]);
                    $brandId = (string) $newBrand->id;
                    $brandCache[$brandUpper] = $brandId;
                }

                // Unidad
                $rawUnit = isset($baseColMap['unit'])
                    ? (string) $sheet->getCell([$baseColMap['unit'], $row])->getValue()
                    : '';
                $cleanUnit = preg_replace('/\s+/', ' ', trim($rawUnit));
                $unit = ($cleanUnit !== '') ? $cleanUnit : 'Unidad';
                $unitUpper = mb_strtoupper($unit, 'UTF-8');

                // Cantidad, precios y campos base
                $rawQuantity = isset($baseColMap['quantity'])
                    ? trim((string) $sheet->getCell([$baseColMap['quantity'], $row])->getValue())
                    : '';
                $rawPriceCompra = isset($baseColMap['price'])
                    ? trim((string) $sheet->getCell([$baseColMap['price'], $row])->getValue())
                    : '';
                $rawPriceVenta = isset($baseColMap['sale_price'])
                    ? trim((string) $sheet->getCell([$baseColMap['sale_price'], $row])->getValue())
                    : '';
                $rawMinStock = isset($baseColMap['min_stock'])
                    ? trim((string) $sheet->getCell([$baseColMap['min_stock'], $row])->getValue())
                    : '';
                $rawExpDate = isset($baseColMap['expiration_date'])
                    ? trim((string) $sheet->getCell([$baseColMap['expiration_date'], $row])->getValue())
                    : '';
                $rawBarcode = isset($baseColMap['barcode'])
                    ? trim((string) $sheet->getCell([$baseColMap['barcode'], $row])->getFormattedValue())
                    : '';

                $quantity = ($rawQuantity !== '' && is_numeric($rawQuantity) && (float) $rawQuantity >= 0)
                    ? (float) $rawQuantity
                    : 0;
                $price = ($rawPriceCompra !== '' && is_numeric($rawPriceCompra) && (float) $rawPriceCompra >= 0)
                    ? (float) $rawPriceCompra
                    : 0;
                $salePrice = ($rawPriceVenta !== '' && is_numeric($rawPriceVenta) && (float) $rawPriceVenta >= 0)
                    ? round((float) $rawPriceVenta, 2)
                    : null;
                $minStock = ($rawMinStock !== '' && is_numeric($rawMinStock))
                    ? (float) $rawMinStock
                    : 0;
                $barcode = ($rawBarcode !== '') ? (string) $rawBarcode : null;

                // Parsear fecha de expiración
                $expirationDate = $this->parseDateValue($rawExpDate);

                // --- 6. EXTRACCIÓN Y VALIDACIÓN DE CAMPOS DINÁMICOS ---
                $rowDynamicAttributes = [];
                $rowDynamicError = null;

                foreach ($dynamicFieldsByKey as $fieldKey => $fieldDef) {
                    $cellCol = $dynColMap[$fieldKey] ?? null;
                    $rawCellVal = $cellCol ? $sheet->getCell([$cellCol, $row])->getValue() : null;

                    $validationResult = $this->validateAndParseDynamicField($fieldDef, $rawCellVal);

                    if (!$validationResult['valid']) {
                        $rowDynamicError = $validationResult['error'];
                        break;
                    }

                    if ($validationResult['value'] !== null) {
                        $rowDynamicAttributes[$fieldKey] = $validationResult['value'];
                    }
                }

                if ($rowDynamicError) {
                    $notImportedCount++;
                    $errors[] = [
                        'fila' => $row,
                        'nombre' => $name,
                        'motivo' => $rowDynamicError,
                    ];
                    continue;
                }

                // Normalizar y asegurar consistencia mediante ProductAttributeService
                $normalizedAttributes = $this->attributeService->merge(
                    $rowDynamicAttributes,
                    $activeDynamicFields
                );

                // --- 7. EVALUACIÓN DE DUPLICADOS Y REGISTRO ---
                $nameKey = mb_strtoupper($name, 'UTF-8');
                $exactKey = $nameKey . '|' . $categoryId . '|' . $brandId;
                $nameCatKey = $nameKey . '|' . $categoryId;

                // CASO A: Mismo Nombre, Categoría y Marca
                if (isset($productsByExactKey[$exactKey])) {
                    $existingEntry = &$productsByExactKey[$exactKey];

                    // Si ya tiene la misma unidad -> se descarta
                    if (isset($existingEntry['units'][$unitUpper])) {
                        $notImportedCount++;
                        $errors[] = [
                            'fila' => $row,
                            'nombre' => $name,
                            'motivo' => "Producto con mismo nombre, categoría, marca y unidad '{$unit}' ya existe en el sistema (descartado).",
                        ];
                        continue;
                    }

                    // Diferente unidad -> registrar en almacén
                    try {
                        $existingId = $existingEntry['id'];
                        DB::transaction(function () use (
                            $existingId, $defaultLocation, $unit, $quantity,
                            $price, $salePrice, $minStock, $expirationDate
                        ) {
                            InventoryWarehouse::create([
                                'product_id' => $existingId,
                                'location_id' => $defaultLocation?->id,
                                'unit' => $unit,
                                'quantity' => round($quantity, 2),
                                'price' => $price,
                                'sale_price' => $salePrice,
                                'min_stock' => $minStock,
                                'expiration_date' => $expirationDate,
                                'stock_quantity' => round($quantity, 2),
                            ]);
                        });

                        $existingEntry['units'][$unitUpper] = true;
                        $importedCount++;

                        $importedList[] = [
                            'id' => $existingId,
                            'fila' => $row,
                            'nombre' => $existingEntry['name'],
                            'slug' => $existingEntry['slug'] ?? '',
                            'sku' => $existingEntry['sku'] ?? '',
                            'categoria' => $catToUse,
                            'marca' => $brandToUse,
                            'unidad' => $unit,
                            'tipo' => 'Nueva unidad en almacén',
                        ];
                        continue;
                    } catch (\Throwable $rowEx) {
                        $notImportedCount++;
                        $errors[] = [
                            'fila' => $row,
                            'nombre' => $name,
                            'motivo' => 'Error al registrar unidad en almacén: ' . $rowEx->getMessage(),
                        ];
                        continue;
                    }
                }

                // CASO B: Mismo Nombre y Categoría con MARCA DIFERENTE -> Concatenar Nombre + Marca
                $hasDifferentBrand = false;
                if (!empty($productsByNameCat[$nameCatKey])) {
                    foreach ($productsByNameCat[$nameCatKey] as $entry) {
                        if ((string) $entry['brand_id'] !== (string) $brandId) {
                            $hasDifferentBrand = true;
                            break;
                        }
                    }
                }

                $targetName = $name;
                if ($hasDifferentBrand) {
                    if (!str_ends_with(mb_strtolower($name, 'UTF-8'), mb_strtolower($brandToUse, 'UTF-8'))) {
                        $targetName = trim($name . ' ' . $brandToUse);
                    }
                }

                $targetNameKey = mb_strtoupper($targetName, 'UTF-8');
                $targetExactKey = $targetNameKey . '|' . $categoryId . '|' . $brandId;

                if (isset($productsByExactKey[$targetExactKey])) {
                    $existingEntry = &$productsByExactKey[$targetExactKey];

                    if (isset($existingEntry['units'][$unitUpper])) {
                        $notImportedCount++;
                        $errors[] = [
                            'fila' => $row,
                            'nombre' => $targetName,
                            'motivo' => "Producto con mismo nombre, categoría, marca y unidad '{$unit}' ya existe en el sistema (descartado).",
                        ];
                        continue;
                    }

                    try {
                        $existingId = $existingEntry['id'];
                        DB::transaction(function () use (
                            $existingId, $defaultLocation, $unit, $quantity,
                            $price, $salePrice, $minStock, $expirationDate
                        ) {
                            InventoryWarehouse::create([
                                'product_id' => $existingId,
                                'location_id' => $defaultLocation?->id,
                                'unit' => $unit,
                                'quantity' => round($quantity, 2),
                                'price' => $price,
                                'sale_price' => $salePrice,
                                'min_stock' => $minStock,
                                'expiration_date' => $expirationDate,
                                'stock_quantity' => round($quantity, 2),
                            ]);
                        });

                        $existingEntry['units'][$unitUpper] = true;
                        $importedCount++;

                        $importedList[] = [
                            'id' => $existingId,
                            'fila' => $row,
                            'nombre' => $existingEntry['name'],
                            'slug' => $existingEntry['slug'] ?? '',
                            'sku' => $existingEntry['sku'] ?? '',
                            'categoria' => $catToUse,
                            'marca' => $brandToUse,
                            'unidad' => $unit,
                            'tipo' => 'Nueva unidad en almacén',
                        ];
                        continue;
                    } catch (\Throwable $rowEx) {
                        $notImportedCount++;
                        $errors[] = [
                            'fila' => $row,
                            'nombre' => $targetName,
                            'motivo' => 'Error al registrar unidad en almacén: ' . $rowEx->getMessage(),
                        ];
                        continue;
                    }
                }

                // CASO C: Registro de NUEVO PRODUCTO con sus atributos dinámicos
                try {
                    $product = null;
                    DB::transaction(function () use (
                        $targetName, $categoryId, $brandId, $barcode, $normalizedAttributes,
                        $defaultLocation, $unit, $quantity,
                        $price, $salePrice, $minStock, $expirationDate,
                        &$product
                    ) {
                        $product = Product::create([
                            'name' => $targetName,
                            'category_id' => $categoryId,
                            'brand_id' => $brandId,
                            'barcode' => $barcode,
                            'attributes' => $normalizedAttributes,
                        ]);

                        if ($quantity > 0 || $price > 0 || $salePrice > 0) {
                            InventoryWarehouse::create([
                                'product_id' => $product->id,
                                'location_id' => $defaultLocation?->id,
                                'unit' => $unit,
                                'quantity' => round($quantity, 2),
                                'price' => $price,
                                'sale_price' => $salePrice,
                                'min_stock' => $minStock,
                                'expiration_date' => $expirationDate,
                                'stock_quantity' => round($quantity, 2),
                            ]);
                        }
                    });

                    $newEntry = [
                        'id' => $product->id,
                        'name' => $product->name,
                        'slug' => $product->slug,
                        'sku' => $product->sku,
                        'category_id' => $categoryId,
                        'brand_id' => $brandId,
                        'units' => $unitUpper ? [$unitUpper => true] : [],
                    ];
                    $productsByExactKey[$targetExactKey] = $newEntry;
                    $targetNameCatKey = $targetNameKey . '|' . $categoryId;
                    $productsByNameCat[$targetNameCatKey][] = $newEntry;

                    $importedCount++;

                    $product->load(['category', 'brand']);
                    $importedList[] = [
                        'id' => $product->id,
                        'fila' => $row,
                        'nombre' => $product->name,
                        'slug' => $product->slug,
                        'sku' => $product->sku,
                        'barcode' => $product->barcode ?? '',
                        'categoria' => $product->category?->full_path ?? $product->category?->name ?? 'VARIOS',
                        'marca' => $product->brand?->name ?? 'DESCONOCIDO',
                        'unidad' => $unit,
                        'tipo' => 'Nuevo producto',
                    ];
                } catch (\Throwable $rowEx) {
                    $notImportedCount++;
                    $errors[] = [
                        'fila' => $row,
                        'nombre' => $targetName,
                        'motivo' => 'Error en base de datos: ' . $rowEx->getMessage(),
                    ];
                }
            }

            $totalProcessed = $importedCount + $notImportedCount;

            return response()->json([
                'success' => true,
                'message' => $importedCount > 0
                    ? "Importación completada: {$importedCount} productos importados exitosamente."
                    : 'Proceso completado: 0 productos importados.',
                'resumen' => [
                    'total_filas' => $totalProcessed,
                    'importados' => $importedCount,
                    'no_importados' => $notImportedCount,
                ],
                'errores' => $errors,
                'importados_lista' => $importedList,
            ], 200);

        } catch (\Throwable $e) {
            return response()->json([
                'message' => 'Error al procesar el archivo: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Valida y parsea el valor de un campo dinámico según su definición y tipo.
     *
     * @return array{valid: bool, value: mixed, error: string|null}
     */
    protected function validateAndParseDynamicField(array $field, mixed $rawValue): array
    {
        $label = $field['label'];
        $isRequired = (bool) $field['is_required'];
        $type = $field['type'];
        $validation = $field['validation'] ?? [];

        // Valor vacío
        $isEmpty = $rawValue === null || trim((string) $rawValue) === '';

        if ($isEmpty) {
            if ($isRequired) {
                return [
                    'valid' => false,
                    'value' => null,
                    'error' => "El campo obligatorio '{$label}' no tiene valor.",
                ];
            }
            return ['valid' => true, 'value' => null, 'error' => null];
        }

        $trimmed = is_string($rawValue) ? trim($rawValue) : $rawValue;

        switch ($type) {
            case BusinessTypeField::TYPE_TEXT:
            case BusinessTypeField::TYPE_TEXTAREA:
                $strVal = (string) $trimmed;
                $max = (int) ($validation['max_length'] ?? ($type === BusinessTypeField::TYPE_TEXTAREA ? 5000 : 255));
                $min = (int) ($validation['min_length'] ?? 0);
                if (mb_strlen($strVal, 'UTF-8') < $min) {
                    return [
                        'valid' => false,
                        'value' => null,
                        'error' => "El campo '{$label}' debe tener al menos {$min} caracteres.",
                    ];
                }
                if (mb_strlen($strVal, 'UTF-8') > $max) {
                    return [
                        'valid' => false,
                        'value' => null,
                        'error' => "El campo '{$label}' no puede superar los {$max} caracteres.",
                    ];
                }
                return ['valid' => true, 'value' => $strVal, 'error' => null];

            case BusinessTypeField::TYPE_NUMBER:
                if (!is_numeric($trimmed) || floor((float) $trimmed) != (float) $trimmed) {
                    return [
                        'valid' => false,
                        'value' => null,
                        'error' => "El campo '{$label}' debe ser un número entero válido.",
                    ];
                }
                $intVal = (int) $trimmed;
                if (isset($validation['min']) && $intVal < (int) $validation['min']) {
                    return [
                        'valid' => false,
                        'value' => null,
                        'error' => "El campo '{$label}' no puede ser menor a {$validation['min']}.",
                    ];
                }
                if (isset($validation['max']) && $intVal > (int) $validation['max']) {
                    return [
                        'valid' => false,
                        'value' => null,
                        'error' => "El campo '{$label}' no puede ser mayor a {$validation['max']}.",
                    ];
                }
                return ['valid' => true, 'value' => $intVal, 'error' => null];

            case BusinessTypeField::TYPE_DECIMAL:
                if (!is_numeric($trimmed)) {
                    return [
                        'valid' => false,
                        'value' => null,
                        'error' => "El campo '{$label}' debe ser un número decimal válido.",
                    ];
                }
                $floatVal = (float) $trimmed;
                if (isset($validation['min']) && $floatVal < (float) $validation['min']) {
                    return [
                        'valid' => false,
                        'value' => null,
                        'error' => "El campo '{$label}' no puede ser menor a {$validation['min']}.",
                    ];
                }
                if (isset($validation['max']) && $floatVal > (float) $validation['max']) {
                    return [
                        'valid' => false,
                        'value' => null,
                        'error' => "El campo '{$label}' no puede ser mayor a {$validation['max']}.",
                    ];
                }
                if (isset($validation['decimals'])) {
                    $decimals = (int) $validation['decimals'];
                    $floatVal = round($floatVal, $decimals);
                }
                return ['valid' => true, 'value' => $floatVal, 'error' => null];

            case BusinessTypeField::TYPE_BOOLEAN:
                $norm = mb_strtolower(trim((string) $trimmed), 'UTF-8');
                if (in_array($norm, ['si', 'sí', '1', 'true', 'verdadero', 's', 'yes', 'y'], true)) {
                    return ['valid' => true, 'value' => true, 'error' => null];
                }
                if (in_array($norm, ['no', '0', 'false', 'falso', 'n'], true)) {
                    return ['valid' => true, 'value' => false, 'error' => null];
                }
                return [
                    'valid' => false,
                    'value' => null,
                    'error' => "El campo '{$label}' debe ser Sí o No.",
                ];

            case BusinessTypeField::TYPE_DATE:
                $parsedDate = $this->parseDateValue((string) $trimmed);
                if (!$parsedDate) {
                    return [
                        'valid' => false,
                        'value' => null,
                        'error' => "El campo '{$label}' debe ser una fecha válida (YYYY-MM-DD).",
                    ];
                }
                return ['valid' => true, 'value' => $parsedDate, 'error' => null];

            case BusinessTypeField::TYPE_SELECT:
                $options = $field['options'] ?? [];
                $strVal = (string) $trimmed;
                // Búsqueda insensible a mayúsculas/minúsculas pero asignando la opción canónica
                $matchedOption = null;
                foreach ($options as $opt) {
                    if (mb_strtolower(trim($opt), 'UTF-8') === mb_strtolower($strVal, 'UTF-8')) {
                        $matchedOption = $opt;
                        break;
                    }
                }
                if ($matchedOption === null) {
                    return [
                        'valid' => false,
                        'value' => null,
                        'error' => "Valor '{$strVal}' no permitido para '{$label}'. Opciones válidas: " . implode(', ', $options),
                    ];
                }
                return ['valid' => true, 'value' => $matchedOption, 'error' => null];

            default:
                return ['valid' => true, 'value' => (string) $trimmed, 'error' => null];
        }
    }

    /**
     * Parsea fechas admitiendo números de serie de Excel o múltiples formatos de fecha en texto.
     */
    protected function parseDateValue(string|int|float|null $val): ?string
    {
        if ($val === null || trim((string) $val) === '') {
            return null;
        }

        $valStr = trim((string) $val);

        if (is_numeric($valStr)) {
            try {
                return ExcelDate::excelToDateTimeObject((float) $valStr)->format('Y-m-d');
            } catch (\Throwable) {}
        }

        foreach (['Y-m-d', 'd/m/Y', 'd-m-Y', 'm/d/Y', 'Y/m/d'] as $fmt) {
            $parsed = \DateTime::createFromFormat($fmt, $valStr);
            if ($parsed && $parsed->format($fmt) === $valStr) {
                return $parsed->format('Y-m-d');
            }
        }

        try {
            $timestamp = strtotime($valStr);
            if ($timestamp !== false) {
                return date('Y-m-d', $timestamp);
            }
        } catch (\Throwable) {}

        return null;
    }

    /**
     * Normaliza un string para comparación de encabezados.
     */
    protected function normalizeString(string $str): string
    {
        $ascii = iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $str);
        if ($ascii === false) {
            $ascii = $str;
        }
        $lowered = strtolower($ascii);
        return (string) preg_replace('/[^a-z0-9]/', '', $lowered);
    }
}
