<?php

namespace App\Services;

use App\Models\BusinessTypeField;
use App\Models\Product;
use Illuminate\Http\Request;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\Cell\DataValidation;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Style\NumberFormat;
use PhpOffice\PhpSpreadsheet\Writer\Csv;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ProductSpreadsheetService
{
    /**
     * Definición canónica de columnas base universales (estructurales).
     */
    public const BASE_COLUMNS = [
        ['key' => 'no', 'label' => 'No.', 'type' => 'number', 'is_required' => false, 'width' => 6],
        ['key' => 'name', 'label' => 'Nombre', 'type' => 'text', 'is_required' => true, 'width' => 35],
        ['key' => 'category', 'label' => 'Categoría', 'type' => 'text', 'is_required' => false, 'width' => 30],
        ['key' => 'brand', 'label' => 'Marca', 'type' => 'text', 'is_required' => false, 'width' => 20],
        ['key' => 'unit', 'label' => 'Unidad', 'type' => 'text', 'is_required' => false, 'width' => 14],
        ['key' => 'quantity', 'label' => 'Cantidad', 'type' => 'number', 'is_required' => false, 'width' => 12],
        ['key' => 'price', 'label' => 'Precio compra', 'type' => 'decimal', 'is_required' => false, 'width' => 16],
        ['key' => 'sale_price', 'label' => 'Precio venta', 'type' => 'decimal', 'is_required' => false, 'width' => 16],
        ['key' => 'min_stock', 'label' => 'Stock mínimo', 'type' => 'number', 'is_required' => false, 'width' => 14],
        ['key' => 'expiration_date', 'label' => 'Fecha expiración', 'type' => 'date', 'is_required' => false, 'width' => 18],
        ['key' => 'barcode', 'label' => 'Código de barras', 'type' => 'text', 'is_required' => false, 'width' => 20],
    ];

    /**
     * Alias de columnas base normalizados para compatibilidad con CSV o plantillas manuales.
     */
    public const BASE_ALIASES = [
        'nombre' => 'name', 'name' => 'name', 'producto' => 'name',
        'categoria' => 'category', 'categorias' => 'category', 'category' => 'category', 'categories' => 'category',
        'marca' => 'brand', 'marcas' => 'brand', 'brand' => 'brand', 'brands' => 'brand',
        'unidad' => 'unit', 'unit' => 'unit',
        'cantidad' => 'quantity', 'quantity' => 'quantity', 'stock' => 'quantity',
        'preciocompra' => 'price', 'precio' => 'price', 'price' => 'price', 'costo' => 'price', 'cost' => 'price',
        'precioventa' => 'sale_price', 'saleprice' => 'sale_price', 'pvp' => 'sale_price',
        'stockminimo' => 'min_stock', 'minstock' => 'min_stock', 'stockmin' => 'min_stock', 'minimo' => 'min_stock',
        'fechaexpiracion' => 'expiration_date', 'expiracion' => 'expiration_date', 'expiration' => 'expiration_date',
        'fechavencimiento' => 'expiration_date', 'vencimiento' => 'expiration_date', 'expdate' => 'expiration_date',
        'codigodebarras' => 'barcode', 'codigobarras' => 'barcode', 'barcode' => 'barcode', 'ean' => 'barcode', 'upc' => 'barcode',
        'no' => 'no', 'num' => 'no', 'numero' => 'no',
    ];

    public function __construct(
        protected ProductAttributeService $attributeService
    ) {}

    /**
     * Obtiene el esquema completo de importación para el tenant actual.
     *
     * @return array{
     *     business_type: array{id: int, name: string, slug: string}|null,
     *     base_fields: array<int, array<string, mixed>>,
     *     dynamic_fields: array<int, array<string, mixed>>
     * }
     */
    public function getSchema(): array
    {
        $contract = $this->attributeService->contractForCurrentTenant();

        return [
            'business_type' => $contract['business_type'],
            'base_fields' => self::BASE_COLUMNS,
            'dynamic_fields' => $contract['fields'],
        ];
    }

    /**
     * Genera y descarga la plantilla de importación con columnas dinámicas.
     */
    public function downloadTemplate(string $format = 'xlsx'): StreamedResponse
    {
        $schema = $this->getSchema();
        $businessType = $schema['business_type'];
        $dynamicFields = $schema['dynamic_fields'];

        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Plantilla Productos');

        $isCsv = strtolower($format) === 'csv';

        // Construir definición unificada de columnas
        $columns = [];
        foreach (self::BASE_COLUMNS as $baseCol) {
            $columns[] = [
                'meta_key' => '__base:' . $baseCol['key'],
                'header' => $baseCol['label'] . ($baseCol['is_required'] ? ' *' : ''),
                'type' => $baseCol['type'],
                'width' => $baseCol['width'],
                'is_dynamic' => false,
                'definition' => $baseCol,
            ];
        }

        foreach ($dynamicFields as $field) {
            $columns[] = [
                'meta_key' => 'key:' . $field['key'],
                'header' => $field['label'] . ($field['is_required'] ? ' *' : ''),
                'type' => $field['type'],
                'width' => max(18, mb_strlen($field['label']) + 4),
                'is_dynamic' => true,
                'definition' => $field,
            ];
        }

        // Fila 1: Encabezados legibles para el usuario
        foreach ($columns as $idx => $col) {
            $colLetter = Coordinate::stringFromColumnIndex($idx + 1);
            $sheet->setCellValue($colLetter . '1', $col['header']);
            $sheet->getColumnDimension($colLetter)->setWidth($col['width']);
        }

        $lastCol = Coordinate::stringFromColumnIndex(count($columns));

        // Estilo de encabezados Fila 1
        $headerColor = $businessType ? '0F766E' : '1E293B';
        $sheet->getStyle('A1:' . $lastCol . '1')->applyFromArray([
            'font' => [
                'bold' => true,
                'color' => ['rgb' => 'FFFFFF'],
                'size' => 11,
            ],
            'fill' => [
                'fillType' => Fill::FILL_SOLID,
                'startColor' => ['rgb' => $headerColor],
            ],
            'alignment' => [
                'horizontal' => Alignment::HORIZONTAL_CENTER,
                'vertical' => Alignment::VERTICAL_CENTER,
            ],
        ]);
        $sheet->getRowDimension(1)->setRowHeight(28);

        // Fila 2: Metadatos técnicos (solo en Excel, oculta)
        if (!$isCsv) {
            foreach ($columns as $idx => $col) {
                $colLetter = Coordinate::stringFromColumnIndex($idx + 1);
                $sheet->setCellValue($colLetter . '2', $col['meta_key']);
            }
            $sheet->getRowDimension(2)->setVisible(false);
            $startSampleRow = 3;
        } else {
            $startSampleRow = 2;
        }

        // Filas de ejemplo coherentes
        $sampleRows = $this->generateSampleRows($columns, $businessType);
        $currentRow = $startSampleRow;
        foreach ($sampleRows as $rowValues) {
            foreach ($rowValues as $colIdx => $val) {
                $colLetter = Coordinate::stringFromColumnIndex($colIdx + 1);
                $sheet->setCellValue($colLetter . $currentRow, $val);
            }
            $sheet->getRowDimension($currentRow)->setRowHeight(20);
            $currentRow++;
        }

        // Reglas de validación de datos y formatos por celda para Excel
        if (!$isCsv) {
            $this->applyDataValidationsAndFormatting($sheet, $columns, $startSampleRow, 500);

            // Hoja 2: Instrucciones
            $this->addInstructionsSheet($spreadsheet, $schema);
            $spreadsheet->setActiveSheetIndex(0);
        }

        // Descarga
        if ($isCsv) {
            $writer = new Csv($spreadsheet);
            $writer->setUseBOM(true);
            $filename = 'plantilla_productos_' . ($businessType['slug'] ?? 'general') . '.csv';
            $contentType = 'text/csv; charset=UTF-8';
        } else {
            $writer = new Xlsx($spreadsheet);
            $filename = 'plantilla_productos_' . ($businessType['slug'] ?? 'general') . '.xlsx';
            $contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        }

        return response()->streamDownload(function () use ($writer) {
            $writer->save('php://output');
        }, $filename, [
            'Content-Type' => $contentType,
            'Cache-Control' => 'max-age=0, no-cache, must-revalidate, proxy-revalidate',
        ]);
    }

    /**
     * Exporta los productos actuales con sus atributos dinámicos correspondientes.
     */
    public function export(string $format = 'xlsx'): StreamedResponse
    {
        $schema = $this->getSchema();
        $businessType = $schema['business_type'];
        $dynamicFields = $schema['dynamic_fields'];

        $products = Product::with(['category.parent', 'brand', 'inventoryWarehouses'])
            ->orderBy('name', 'asc')
            ->get();

        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Productos');

        // Construir columnas
        $columns = [];
        foreach (self::BASE_COLUMNS as $baseCol) {
            $columns[] = [
                'meta_key' => '__base:' . $baseCol['key'],
                'header' => $baseCol['label'],
                'type' => $baseCol['type'],
                'width' => $baseCol['width'],
                'is_dynamic' => false,
                'definition' => $baseCol,
            ];
        }

        foreach ($dynamicFields as $field) {
            $columns[] = [
                'meta_key' => 'key:' . $field['key'],
                'header' => $field['label'],
                'type' => $field['type'],
                'width' => max(18, mb_strlen($field['label']) + 4),
                'is_dynamic' => true,
                'definition' => $field,
            ];
        }

        // Fila 1: Encabezados
        foreach ($columns as $idx => $col) {
            $colLetter = Coordinate::stringFromColumnIndex($idx + 1);
            $sheet->setCellValue($colLetter . '1', $col['header']);
            $sheet->getColumnDimension($colLetter)->setWidth($col['width']);
        }

        $lastCol = Coordinate::stringFromColumnIndex(count($columns));
        $sheet->getStyle('A1:' . $lastCol . '1')->applyFromArray([
            'font' => [
                'bold' => true,
                'color' => ['rgb' => 'FFFFFF'],
                'size' => 11,
            ],
            'fill' => [
                'fillType' => Fill::FILL_SOLID,
                'startColor' => ['rgb' => '0F766E'],
            ],
            'alignment' => [
                'horizontal' => Alignment::HORIZONTAL_CENTER,
                'vertical' => Alignment::VERTICAL_CENTER,
            ],
        ]);
        $sheet->getRowDimension(1)->setRowHeight(26);

        // Filas de datos
        $rowNum = 2;
        foreach ($products as $idx => $product) {
            $inv = $product->inventoryWarehouses->first();
            $catPath = $product->category?->full_path
                ? str_replace(' > ', ',', $product->category->full_path)
                : ($product->category?->name ?? 'VARIOS');

            $prodAttributes = is_array($product->attributes) ? $product->attributes : [];

            foreach ($columns as $colIdx => $col) {
                $colLetter = Coordinate::stringFromColumnIndex($colIdx + 1);

                if (!$col['is_dynamic']) {
                    $baseKey = $col['definition']['key'];
                    $val = match ($baseKey) {
                        'no' => $idx + 1,
                        'name' => $product->name,
                        'category' => $catPath,
                        'brand' => $product->brand?->name ?? 'DESCONOCIDO',
                        'unit' => $inv?->unit ?? '',
                        'quantity' => $inv?->quantity ?? 0,
                        'price' => $inv?->price ?? 0,
                        'sale_price' => $inv?->sale_price ?? 0,
                        'min_stock' => $inv?->min_stock ?? 0,
                        'expiration_date' => $inv?->expiration_date?->format('Y-m-d') ?? '',
                        'barcode' => $product->barcode ?? '',
                        default => '',
                    };
                } else {
                    $dynKey = $col['definition']['key'];
                    $rawVal = $prodAttributes[$dynKey] ?? null;

                    if ($col['type'] === BusinessTypeField::TYPE_BOOLEAN) {
                        $val = $rawVal === null ? '' : ($rawVal ? 'Sí' : 'No');
                    } elseif (is_array($rawVal)) {
                        $val = implode(', ', $rawVal);
                    } else {
                        $val = $rawVal ?? '';
                    }
                }

                if ($col['type'] === 'text' || $col['type'] === 'textarea' || ($col['is_dynamic'] && $col['type'] === BusinessTypeField::TYPE_TEXT)) {
                    $sheet->setCellValueExplicit($colLetter . $rowNum, (string) $val, \PhpOffice\PhpSpreadsheet\Cell\DataType::TYPE_STRING);
                } elseif ($col['meta_key'] === '__base:barcode') {
                    $sheet->setCellValueExplicit($colLetter . $rowNum, (string) $val, \PhpOffice\PhpSpreadsheet\Cell\DataType::TYPE_STRING);
                } else {
                    $sheet->setCellValue($colLetter . $rowNum, $val);
                }
            }

            $sheet->getRowDimension($rowNum)->setRowHeight(20);
            $rowNum++;
        }

        $isCsv = strtolower($format) === 'csv';
        if ($isCsv) {
            $writer = new Csv($spreadsheet);
            $writer->setUseBOM(true);
            $filename = 'productos_' . date('Y-m-d_His') . '.csv';
            $contentType = 'text/csv; charset=UTF-8';
        } else {
            $writer = new Xlsx($spreadsheet);
            $filename = 'productos_' . date('Y-m-d_His') . '.xlsx';
            $contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        }

        return response()->streamDownload(function () use ($writer) {
            $writer->save('php://output');
        }, $filename, [
            'Content-Type' => $contentType,
            'Cache-Control' => 'max-age=0, no-cache, must-revalidate, proxy-revalidate',
        ]);
    }

    /**
     * Aplica validaciones de celda de Excel (listas desplegables) y formatos de datos.
     */
    protected function applyDataValidationsAndFormatting($sheet, array $columns, int $startRow, int $endRow): void
    {
        foreach ($columns as $idx => $col) {
            $colLetter = Coordinate::stringFromColumnIndex($idx + 1);
            $type = $col['type'];

            // Formato de celda
            if ($type === BusinessTypeField::TYPE_DATE || $col['meta_key'] === '__base:expiration_date') {
                $sheet->getStyle("{$colLetter}{$startRow}:{$colLetter}{$endRow}")
                    ->getNumberFormat()
                    ->setFormatCode('yyyy-mm-dd');
            } elseif ($type === BusinessTypeField::TYPE_DECIMAL || in_array($col['meta_key'], ['__base:price', '__base:sale_price'])) {
                $sheet->getStyle("{$colLetter}{$startRow}:{$colLetter}{$endRow}")
                    ->getNumberFormat()
                    ->setFormatCode('#,##0.00');
            } elseif ($type === BusinessTypeField::TYPE_NUMBER || in_array($col['meta_key'], ['__base:no', '__base:quantity', '__base:min_stock'])) {
                $sheet->getStyle("{$colLetter}{$startRow}:{$colLetter}{$endRow}")
                    ->getNumberFormat()
                    ->setFormatCode('#,##0');
            } elseif ($col['meta_key'] === '__base:barcode') {
                $sheet->getStyle("{$colLetter}{$startRow}:{$colLetter}{$endRow}")
                    ->getNumberFormat()
                    ->setFormatCode(NumberFormat::FORMAT_TEXT);
            }

            // Validaciones desplegables (Select o Booleano)
            $isSelect = $col['is_dynamic'] && $type === BusinessTypeField::TYPE_SELECT && !empty($col['definition']['options']);
            $isBoolean = $col['is_dynamic'] && $type === BusinessTypeField::TYPE_BOOLEAN;

            if ($isSelect || $isBoolean) {
                $listFormula = $isBoolean
                    ? '"Sí,No"'
                    : '"' . implode(',', array_slice($col['definition']['options'], 0, 30)) . '"';

                for ($r = $startRow; $r <= min($startRow + 100, $endRow); $r++) {
                    $validation = $sheet->getCell("{$colLetter}{$r}")->getDataValidation();
                    $validation->setType(DataValidation::TYPE_LIST);
                    $validation->setErrorStyle(DataValidation::STYLE_INFORMATION);
                    $validation->setAllowBlank(true);
                    $validation->setShowDropDown(true);
                    $validation->setShowInputMessage(true);
                    $validation->setShowErrorMessage(true);
                    $validation->setErrorTitle('Opción inválida');
                    $validation->setError('Seleccione un valor válido de la lista desplegable.');
                    $validation->setFormula1($listFormula);
                }
            }
        }
    }

    /**
     * Hoja secundaria con instrucciones claras para el usuario del tenant.
     */
    protected function addInstructionsSheet(Spreadsheet $spreadsheet, array $schema): void
    {
        $sheet = $spreadsheet->createSheet();
        $sheet->setTitle('Instrucciones');

        $businessTypeName = $schema['business_type']['name'] ?? 'General';

        $sheet->setCellValue('A1', 'GUÍA DE IMPORTACIÓN DE PRODUCTOS — ' . mb_strtoupper($businessTypeName, 'UTF-8'));
        $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(14)->getColor()->setRGB('0F766E');

        $instructions = [
            ['1. Estructura del Archivo', 'La primera fila contiene los encabezados. No elimine ni reordene las columnas.'],
            ['2. Campo Obligatorio Base', 'El campo "Nombre" es estrictamente obligatorio para todos los productos.'],
            ['3. Categorías Jerárquicas', 'Puede definir categorías anidadas separadas por comas. Ej: Alimentos,Lácteos,Frescos'],
            ['4. Marcas', 'Si la marca no se especifica, se asignará "DESCONOCIDO". Si no existe, se creará automáticamente.'],
            ['5. Código de Barras', 'Se guarda como texto para no perder ceros a la izquierda.'],
            ['6. Precios y Cantidades', 'Utilice punto (.) para decimales. Si cantidad > 0, se registrará el stock inicial en almacén.'],
            ['7. Fechas', 'Formato recomendado: YYYY-MM-DD (ej: 2026-12-31).'],
        ];

        $r = 3;
        foreach ($instructions as [$title, $desc]) {
            $sheet->setCellValue("A{$r}", $title);
            $sheet->setCellValue("B{$r}", $desc);
            $sheet->getStyle("A{$r}")->getFont()->setBold(true);
            $r++;
        }

        // Listar campos dinámicos específicos del negocio
        if (!empty($schema['dynamic_fields'])) {
            $r++;
            $sheet->setCellValue("A{$r}", 'CAMPOS ESPECÍFICOS DEL TIPO DE NEGOCIO (' . $businessTypeName . '):');
            $sheet->getStyle("A{$r}")->getFont()->setBold(true)->getColor()->setRGB('0F766E');
            $r++;

            $sheet->setCellValue("A{$r}", 'Campo');
            $sheet->setCellValue("B{$r}", 'Tipo');
            $sheet->setCellValue("C{$r}", 'Obligatorio');
            $sheet->setCellValue("D{$r}", 'Detalle / Opciones');
            $sheet->getStyle("A{$r}:D{$r}")->getFont()->setBold(true);
            $r++;

            foreach ($schema['dynamic_fields'] as $df) {
                $optionsStr = !empty($df['options']) ? implode(', ', $df['options']) : '-';
                $sheet->setCellValue("A{$r}", $df['label']);
                $sheet->setCellValue("B{$r}", $df['type']);
                $sheet->setCellValue("C{$r}", $df['is_required'] ? 'SÍ' : 'NO');
                $sheet->setCellValue("D{$r}", $optionsStr);
                $r++;
            }
        }

        $sheet->getColumnDimension('A')->setWidth(30);
        $sheet->getColumnDimension('B')->setWidth(50);
        $sheet->getColumnDimension('C')->setWidth(15);
        $sheet->getColumnDimension('D')->setWidth(40);
    }

    /**
     * Genera filas de ejemplo adaptadas a las columnas base y dinámicas.
     */
    protected function generateSampleRows(array $columns, ?array $businessType): array
    {
        $sampleRow1 = [];
        $sampleRow2 = [];

        foreach ($columns as $idx => $col) {
            if (!$col['is_dynamic']) {
                $key = $col['definition']['key'];
                $val1 = match ($key) {
                    'no' => 1,
                    'name' => 'Producto Ejemplo 1',
                    'category' => 'General,Principal',
                    'marca' => 'Marca Ejemplo',
                    'unit' => 'Unidad',
                    'quantity' => 50,
                    'price' => 15.00,
                    'sale_price' => 25.00,
                    'min_stock' => 5,
                    'expiration_date' => '2027-12-31',
                    'barcode' => '7700001234567',
                    default => '',
                };
                $val2 = match ($key) {
                    'no' => 2,
                    'name' => 'Producto Ejemplo 2',
                    'category' => 'General',
                    'marca' => 'Marca Alterna',
                    'unit' => 'Pieza',
                    'quantity' => 10,
                    'price' => 50.00,
                    'sale_price' => 80.00,
                    'min_stock' => 2,
                    'expiration_date' => '',
                    'barcode' => '',
                    default => '',
                };
            } else {
                $type = $col['type'];
                $def = $col['definition'];
                $val1 = match ($type) {
                    BusinessTypeField::TYPE_TEXT => 'Valor de prueba',
                    BusinessTypeField::TYPE_TEXTAREA => 'Descripción detallada de prueba',
                    BusinessTypeField::TYPE_NUMBER => 10,
                    BusinessTypeField::TYPE_DECIMAL => 12.50,
                    BusinessTypeField::TYPE_BOOLEAN => 'Sí',
                    BusinessTypeField::TYPE_DATE => '2026-10-15',
                    BusinessTypeField::TYPE_SELECT => !empty($def['options']) ? $def['options'][0] : '',
                    default => '',
                };
                $val2 = match ($type) {
                    BusinessTypeField::TYPE_BOOLEAN => 'No',
                    BusinessTypeField::TYPE_SELECT => !empty($def['options']) && count($def['options']) > 1 ? $def['options'][1] : '',
                    default => '',
                };
            }

            $sampleRow1[] = $val1;
            $sampleRow2[] = $val2;
        }

        return [$sampleRow1, $sampleRow2];
    }
}
