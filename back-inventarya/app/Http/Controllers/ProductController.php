<?php

namespace App\Http\Controllers;

use App\Http\Requests\ProductRequest;
use App\Models\Brand;
use App\Models\Category;
use App\Models\InventoryStore;
use App\Models\InventoryWarehouse;
use App\Models\Location;
use App\Models\Product;
use App\Models\ProductImage;
use App\Services\FileStorageService;
use App\Services\ProductAttributeService;
use App\Services\ProductImportService;
use App\Services\ProductSpreadsheetService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ProductController extends Controller
{
    /**
     * Display a listing of products with their category hierarchy and brand.
     */
    public function index(): JsonResponse
    {
        $products = Product::with(['category', 'brand'])
            ->orderBy('id', 'desc')
            ->get()
            ->map(function ($product) {
                return [
                    'id' => $product->id,
                    'name' => $product->name,
                    'slug' => $product->slug,
                    'sku' => $product->sku,
                    'barcode' => $product->barcode,
                    'sin_product_code' => $product->sin_product_code,
                    'sin_activity_code' => $product->sin_activity_code,
                    'sin_unit_code' => $product->sin_unit_code,
                    'description' => $product->description,
                    'image' => $product->image,
                    'thumbnail' => $product->image,
                    'category_id' => $product->category_id,
                    'category' => $product->category?->name ?? 'VARIOS',
                    'category_path' => $product->category?->full_path ?? $product->category?->name ?? 'VARIOS',
                    'color' => $product->category?->color ?? '#6366f1',
                    'brand_id' => $product->brand_id,
                    'brand' => $product->brand?->name ?? 'DESCONOCIDO',
                    'attributes' => $product->attributes ?: new \stdClass,
                    'created_at' => $product->created_at,
                    'updated_at' => $product->updated_at,
                ];
            });

        return response()->json($products);
    }

    /**
     * Display the specified product with relations and gallery.
     */
    public function show(string $id): JsonResponse
    {
        if (!Str::isUuid($id)) {
            return response()->json(['message' => 'Producto no encontrado'], 404);
        }

        $product = Product::with([
            'category',
            'brand',
            'productImages',
            'inventoryWarehouses.location',
            'inventoryStore.store',
            'inventoryStore.location',
        ])->find($id);

        if (!$product) {
            return response()->json(['message' => 'Producto no encontrado'], 404);
        }

        $productInventoryWarehouse = $product->inventoryWarehouses->map(function ($inv) {
            $inv->location_name = $inv->location?->name;
            $inv->location_path = $inv->location?->full_path;

            return $inv;
        });

        $productInventoryStore = $product->inventoryStore->map(function ($inv) {
            $inv->store_name = $inv->store?->name;
            $inv->location_name = $inv->location?->name;
            $inv->location_path = $inv->location?->full_path;

            return $inv;
        });

        return response()->json([
            'id' => $product->id,
            'name' => $product->name,
            'slug' => $product->slug,
            'sku' => $product->sku,
            'barcode' => $product->barcode,
            'sin_product_code' => $product->sin_product_code,
            'sin_activity_code' => $product->sin_activity_code,
            'sin_unit_code' => $product->sin_unit_code,
            'description' => $product->description,
            'image' => $product->image,
            'thumbnail' => $product->image,
            'category_id' => $product->category_id,
            'category' => $product->category?->name ?? 'VARIOS',
            'category_path' => $product->category?->full_path ?? $product->category?->name ?? 'VARIOS',
            'color' => $product->category?->color ?? '#6366f1',
            'brand_id' => $product->brand_id,
            'brand' => $product->brand?->name ?? 'DESCONOCIDO',
            'attributes' => $product->attributes ?: new \stdClass,
            'product_images' => $product->productImages,
            'productInventoryWarehouse' => $productInventoryWarehouse,
            'productInventoryStore' => $productInventoryStore,
            'created_at' => $product->created_at,
            'updated_at' => $product->updated_at,
        ]);
    }

    /**
     * Get a product by slug including gallery and inventory.
     */
    public function getProductBySlug(string $slug): JsonResponse
    {
        $product = Product::with(['category', 'brand'])->where('slug', $slug)->first();
        if (!$product) {
            return response()->json(['message' => 'Producto no encontrado'], 404);
        }

        $formattedProduct = [
            'id' => $product->id,
            'name' => $product->name,
            'slug' => $product->slug,
            'sku' => $product->sku,
            'barcode' => $product->barcode,
            'sin_product_code' => $product->sin_product_code,
            'sin_activity_code' => $product->sin_activity_code,
            'sin_unit_code' => $product->sin_unit_code,
            'description' => $product->description,
            'image' => $product->image,
            'thumbnail' => $product->image,
            'category_id' => $product->category_id,
            'category' => $product->category?->name ?? 'VARIOS',
            'category_path' => $product->category?->full_path ?? $product->category?->name ?? 'VARIOS',
            'color' => $product->category?->color ?? '#6366f1',
            'brand_id' => $product->brand_id,
            'brand' => $product->brand?->name ?? 'DESCONOCIDO',
            'attributes' => $product->attributes ?: new \stdClass,
            'created_at' => $product->created_at,
            'updated_at' => $product->updated_at,
        ];

        /* Product Images */
        $productImages = ProductImage::where('product_id', $product->id)->get();

        /* Inventory Warehouse */
        $productInventoryWarehouse = InventoryWarehouse::with('location')
            ->where('product_id', $product->id)
            ->get()
            ->map(function ($inv) {
                $inv->location_name = $inv->location?->name;
                $inv->location_path = $inv->location?->full_path;

                return $inv;
            });

        /* Inventory Store */
        $productInventoryStore = InventoryStore::with(['store', 'location'])
            ->where('product_id', $product->id)
            ->get()
            ->map(function ($inventory) {
                $inventory->store_name = $inventory->store?->name;
                $inventory->location_name = $inventory->location?->name;
                $inventory->location_path = $inventory->location?->full_path;

                return $inventory;
            });

        return response()->json([
            'product' => $formattedProduct,
            'productImages' => $productImages,
            'productInventoryWarehouse' => $productInventoryWarehouse,
            'productInventoryStore' => $productInventoryStore,
        ], 200);
    }

    /**
     * Get a product by SKU or barcode including inventory store and warehouse relations.
     */
    public function getProductBySku(string $sku): JsonResponse
    {
        $cleanSku = trim($sku);
        $product = Product::with(['category', 'brand'])
            ->where('sku', $cleanSku)
            ->orWhere('barcode', $cleanSku)
            ->orWhere('slug', $cleanSku)
            ->first();

        if (!$product) {
            return response()->json(['message' => 'Producto no encontrado por SKU/código: ' . $sku], 404);
        }

        $formattedProduct = [
            'id' => $product->id,
            'name' => $product->name,
            'slug' => $product->slug,
            'sku' => $product->sku,
            'barcode' => $product->barcode,
            'sin_product_code' => $product->sin_product_code,
            'sin_activity_code' => $product->sin_activity_code,
            'sin_unit_code' => $product->sin_unit_code,
            'description' => $product->description,
            'image' => $product->image,
            'thumbnail' => $product->image,
            'category_id' => $product->category_id,
            'category' => $product->category?->name ?? 'VARIOS',
            'category_path' => $product->category?->full_path ?? $product->category?->name ?? 'VARIOS',
            'color' => $product->category?->color ?? '#6366f1',
            'brand_id' => $product->brand_id,
            'brand' => $product->brand?->name ?? 'DESCONOCIDO',
            'attributes' => $product->attributes ?: new \stdClass,
            'created_at' => $product->created_at,
            'updated_at' => $product->updated_at,
        ];

        /* Product Inventory Store */
        $productInventoryStore = InventoryStore::with(['store', 'location'])
            ->where('product_id', $product->id)
            ->get()
            ->map(function ($inventory) {
                return [
                    'id' => $inventory->id,
                    'inventory_id' => $inventory->id,
                    'store_id' => $inventory->store_id,
                    'store_name' => $inventory->store?->name,
                    'quantity' => $inventory->quantity,
                    'stock' => $inventory->stock_quantity,
                    'stock_quantity' => $inventory->stock_quantity,
                    'min_stock' => $inventory->min_stock,
                    'is_public' => (bool) $inventory->is_public,
                    'price' => $inventory->price,
                    'sale_price' => $inventory->sale_price,
                    'location_id' => $inventory->location_id,
                    'location_name' => $inventory->location?->name,
                    'location_path' => $inventory->location?->full_path,
                ];
            });

        return response()->json([
            'product' => $formattedProduct,
            'productInventoryStore' => $productInventoryStore,
        ], 200);
    }

    /**
     * Store a newly created product in storage.
     */
    public function store(ProductRequest $request): JsonResponse
    {
        $tenant = tenant();
        if ($tenant) {
            $check = app(\App\Services\TenantLimitService::class)->canCreateProduct($tenant);
            if (!$check['allowed']) {
                return response()->json([
                    'code' => $check['code'] ?? 'PLAN_LIMIT_REACHED',
                    'message' => $check['message'] ?? 'Has alcanzado el límite de productos de tu plan.',
                    'limit' => $check['limit'] ?? null,
                    'current' => $check['current'] ?? null,
                ], 422);
            }
        }

        $data = $request->validated();
        $data['attributes'] = app(ProductAttributeService::class)->merge(
            (array) ($data['attributes'] ?? []),
            app(ProductAttributeService::class)->activeFieldsForCurrentTenant(),
        );
        $newImagePath = null;

        if ($request->filled('image')) {
            try {
                $upload = FileStorageService::upload(
                    $request->image,
                    'products',
                    tenant('id') ?? 'default'
                );
                $newImagePath = $upload['path'];
                $data['image'] = $newImagePath;
            } catch (\Throwable $exception) {
                return response()->json(['message' => 'Error al subir la imagen: ' . $exception->getMessage()], 422);
            }
        }

        try {
            $product = Product::create($data);
        } catch (\Throwable $exception) {
            if ($newImagePath) {
                FileStorageService::delete($newImagePath);
            }
            throw $exception;
        }

        $product->load(['category', 'brand']);

        return response()->json([
            'message' => 'Producto registrado correctamente',
            'product' => $product,
        ], 201);
    }

    /**
     * Update the specified product in storage.
     */
    public function update(ProductRequest $request, string $id): JsonResponse
    {
        if (!Str::isUuid($id)) {
            return response()->json(['message' => 'Producto no encontrado'], 404);
        }

        $product = Product::find($id);
        if (!$product) {
            return response()->json(['message' => 'Producto no encontrado'], 404);
        }

        $data = $request->validated();
        if (array_key_exists('attributes', $data)) {
            $data['attributes'] = app(ProductAttributeService::class)->merge(
                (array) $data['attributes'],
                app(ProductAttributeService::class)->activeFieldsForCurrentTenant(),
                (array) $product->attributes,
            );
        }
        $oldImagePath = $product->getRawOriginal('image');
        $newImagePath = null;

        if (
            $request->filled('image')
            && !FileStorageService::referencesMatch($request->image, $oldImagePath)
        ) {
            try {
                $upload = FileStorageService::upload(
                    $request->image,
                    'products',
                    tenant('id') ?? 'default'
                );
                $newImagePath = $upload['path'];
                $data['image'] = $newImagePath;
            } catch (\Throwable $exception) {
                return response()->json(['message' => 'Error al actualizar imagen: ' . $exception->getMessage()], 422);
            }
        } else {
            unset($data['image']);
        }

        try {
            $product->update($data);
        } catch (\Throwable $exception) {
            if ($newImagePath) {
                FileStorageService::delete($newImagePath);
            }
            throw $exception;
        }

        if (
            $newImagePath && $oldImagePath
            && !FileStorageService::referencesMatch($oldImagePath, $newImagePath)
        ) {
            FileStorageService::delete($oldImagePath);
        }

        $product->load(['category', 'brand']);

        return response()->json([
            'message' => 'Producto actualizado correctamente',
            'product' => $product,
        ], 200);
    }

    /**
     * Remove the specified product from storage.
     */
    public function destroy(string $id): JsonResponse
    {
        if (!Str::isUuid($id)) {
            return response()->json(['message' => 'Producto no encontrado'], 404);
        }

        $product = Product::with('productImages')->find($id);
        if (!$product) {
            return response()->json(['message' => 'Producto no encontrado'], 404);
        }

        // Eliminar imágenes de la galería del disco
        foreach ($product->productImages as $pi) {
            $rawImg = $pi->getRawOriginal('image') ?? $pi->image_key;
            if ($rawImg) {
                FileStorageService::delete($rawImg);
            }
            $pi->delete();
        }

        // Eliminar imagen principal del storage
        $mainRaw = $product->getRawOriginal('image');
        if ($mainRaw) {
            FileStorageService::delete($mainRaw);
        }

        // Eliminar items de movimientos de stock para evitar violaciones de clave foránea
        DB::table('stock_movement_items')->where('product_id', $product->id)->delete();

        $product->delete();

        return response()->json([
            'message' => 'Producto eliminado correctamente',
        ], 200);
    }

    /**
     * Remove all products and dependent records from storage.
     */
    public function destroyAll(): JsonResponse
    {
        DB::beginTransaction();
        try {
            $products = Product::with('productImages')->get();
            foreach ($products as $product) {
                // Eliminar imágenes de la galería del disco
                foreach ($product->productImages as $pi) {
                    $rawImg = $pi->getRawOriginal('image') ?? $pi->image_key;
                    if ($rawImg) {
                        FileStorageService::delete($rawImg);
                    }
                }
                // Eliminar imagen principal del storage
                $mainRaw = $product->getRawOriginal('image');
                if ($mainRaw) {
                    FileStorageService::delete($mainRaw);
                }
            }

            // Limpiar registros dependientes para integridad referencial
            DB::table('stock_movement_items')->delete();
            DB::table('stock_movements')->delete();
            DB::table('inventory_warehouses')->delete();
            DB::table('inventory_stores')->delete();
            DB::table('sale_details')->delete();
            DB::table('product_images')->delete();

            $deletedCount = Product::query()->delete();

            DB::commit();

            return response()->json([
                'message' => "Se eliminaron {$deletedCount} productos correctamente",
                'deleted_count' => $deletedCount,
            ], 200);
        } catch (\Throwable $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'Error al eliminar todos los productos: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Obtener el esquema de importación de productos (base y dinámico) según el tipo de negocio.
     */
    public function importSchema(ProductSpreadsheetService $spreadsheetService): JsonResponse
    {
        return response()->json($spreadsheetService->getSchema());
    }

    /**
     * Descargar plantilla Excel/CSV para importación de productos según el tipo de negocio.
     */
    public function downloadTemplate(Request $request, ProductSpreadsheetService $spreadsheetService): StreamedResponse
    {
        $format = (string) $request->query('format', 'xlsx');

        return $spreadsheetService->downloadTemplate($format);
    }

    /**
     * Exportar todos los productos a Excel o CSV con sus atributos dinámicos correspondientes.
     */
    public function export(Request $request, ProductSpreadsheetService $spreadsheetService): StreamedResponse
    {
        $format = (string) $request->query('format', 'xlsx');

        return $spreadsheetService->export($format);
    }

    /**
     * Importar productos desde Excel/CSV con soporte dinámico y reporte detallado.
     */
    public function import(Request $request, ProductImportService $importService): JsonResponse
    {
        return $importService->import($request);
    }
}
