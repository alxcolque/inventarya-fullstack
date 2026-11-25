<?php

namespace Tests\Feature;

use App\Http\Middleware\InitializeTenancyFlexible;
use App\Models\Brand;
use App\Models\BusinessType;
use App\Models\BusinessTypeField;
use App\Models\Category;
use App\Models\InventoryWarehouse;
use App\Models\Location;
use App\Models\Product;
use App\Models\Tenant;
use App\Models\User;
use App\Services\ProductAttributeService;
use App\Services\ProductSpreadsheetService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Tests\TestCase;

class ProductDynamicSpreadsheetTest extends TestCase
{
    private Tenant $pharmacyTenant;
    private Tenant $clothingTenant;
    private BusinessType $pharmacyType;
    private BusinessType $clothingType;
    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'database.connections.central' => [
                'driver' => 'sqlite',
                'database' => ':memory:',
                'prefix' => '',
                'foreign_key_constraints' => true,
            ],
            'database.connections.tenant' => [
                'driver' => 'sqlite',
                'database' => ':memory:',
                'prefix' => '',
                'foreign_key_constraints' => true,
            ],
            'database.default' => 'central',
            'tenancy.central_domains' => ['localhost'],
        ]);

        DB::purge('central');
        DB::purge('tenant');
        Cache::flush();

        $this->createCentralSchema();
        $this->createTenantSchema();
        $this->seedBusinessTypesAndTenants();
    }

    protected function tearDown(): void
    {
        if (tenancy()->initialized) {
            tenancy()->end();
        }
        parent::tearDown();
    }

    private function createCentralSchema(): void
    {
        $schema = Schema::connection('central');

        $schema->create('business_types', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100);
            $table->string('slug', 100)->unique();
            $table->text('description')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        $schema->create('business_type_fields', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_type_id')->constrained('business_types')->cascadeOnDelete();
            $table->string('key', 100);
            $table->string('label', 150);
            $table->string('type', 30);
            $table->boolean('is_required')->default(false);
            $table->boolean('is_active')->default(true);
            $table->json('options')->nullable();
            $table->json('validation')->nullable();
            $table->integer('sort_order')->default(0);
            $table->timestamps();

            $table->unique(['business_type_id', 'key']);
        });

        $schema->create('tenants', function (Blueprint $table) {
            $table->string('id', 36)->primary();
            $table->string('name');
            $table->string('slug')->unique();
            $table->string('status')->default('active');
            $table->string('database');
            $table->json('data')->nullable();
            $table->foreignId('business_type_id')->nullable()->constrained('business_types')->restrictOnDelete();
            $table->timestamps();
        });
    }

    private function createTenantSchema(): void
    {
        $schema = Schema::connection('tenant');

        $schema->create('users', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('email')->unique();
            $table->string('password');
            $table->string('role')->default('owner');
            $table->string('status')->default('active');
            $table->timestamps();
        });

        $schema->create('categories', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('slug')->nullable();
            $table->string('color', 20)->default('#6366f1');
            $table->foreignId('parent_id')->nullable();
            $table->timestamps();
        });

        $schema->create('brands', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('slug')->nullable();
            $table->timestamps();
        });

        $schema->create('locations', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->timestamps();
        });

        $schema->create('products', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name');
            $table->string('slug')->nullable()->unique();
            $table->string('sku')->nullable();
            $table->string('barcode', 100)->nullable();
            $table->string('sin_product_code')->nullable();
            $table->string('sin_activity_code')->nullable();
            $table->integer('sin_unit_code')->nullable();
            $table->text('description')->nullable();
            $table->string('image')->nullable();
            $table->foreignId('category_id')->nullable();
            $table->foreignId('brand_id')->nullable();
            $table->json('attributes')->default('{}');
            $table->timestamps();
        });

        $schema->create('product_images', function (Blueprint $table) {
            $table->id();
            $table->foreignUuid('product_id');
            $table->string('image');
            $table->timestamps();
        });

        $schema->create('inventory_warehouses', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('product_id');
            $table->foreignId('location_id')->nullable();
            $table->string('unit', 50)->nullable();
            $table->decimal('quantity', 10, 3)->default(0);
            $table->decimal('price', 10, 2)->default(0);
            $table->decimal('sale_price', 10, 2)->nullable();
            $table->decimal('min_stock', 10, 3)->default(0);
            $table->date('expiration_date')->nullable();
            $table->decimal('stock_quantity', 10, 3)->default(0);
            $table->timestamps();
        });
    }

    private function seedBusinessTypesAndTenants(): void
    {
        // Tipo 1: Farmacia
        $this->pharmacyType = BusinessType::create([
            'name' => 'Farmacia',
            'slug' => 'farmacia',
            'description' => 'Medicamentos y salud',
            'is_active' => true,
        ]);

        BusinessTypeField::create([
            'business_type_id' => $this->pharmacyType->id,
            'key' => 'active_ingredient',
            'label' => 'Principio activo',
            'type' => 'text',
            'is_required' => true,
            'is_active' => true,
            'sort_order' => 1,
        ]);

        BusinessTypeField::create([
            'business_type_id' => $this->pharmacyType->id,
            'key' => 'prescription_required',
            'label' => 'Receta obligatoria',
            'type' => 'boolean',
            'is_required' => false,
            'is_active' => true,
            'sort_order' => 2,
        ]);

        BusinessTypeField::create([
            'business_type_id' => $this->pharmacyType->id,
            'key' => 'presentation',
            'label' => 'Presentación',
            'type' => 'select',
            'is_required' => false,
            'is_active' => true,
            'options' => ['Tableta', 'Jarabe', 'Cápsula', 'Inyectable'],
            'sort_order' => 3,
        ]);

        // Campo inactivo (no debe aparecer en plantilla ni exportación)
        BusinessTypeField::create([
            'business_type_id' => $this->pharmacyType->id,
            'key' => 'legacy_batch',
            'label' => 'Lote antiguo',
            'type' => 'text',
            'is_required' => false,
            'is_active' => false,
            'sort_order' => 99,
        ]);

        // Tipo 2: Ropa
        $this->clothingType = BusinessType::create([
            'name' => 'Ropa y Calzado',
            'slug' => 'ropa',
            'description' => 'Textil y moda',
            'is_active' => true,
        ]);

        BusinessTypeField::create([
            'business_type_id' => $this->clothingType->id,
            'key' => 'size',
            'label' => 'Talla',
            'type' => 'select',
            'is_required' => true,
            'is_active' => true,
            'options' => ['XS', 'S', 'M', 'L', 'XL'],
            'sort_order' => 1,
        ]);

        BusinessTypeField::create([
            'business_type_id' => $this->clothingType->id,
            'key' => 'color',
            'label' => 'Color',
            'type' => 'text',
            'is_required' => false,
            'is_active' => true,
            'sort_order' => 2,
        ]);

        // Tenants
        $this->pharmacyTenant = Tenant::create([
            'id' => 'tenant-pharma',
            'name' => 'Farmacia San Lucas',
            'slug' => 'farmacia-san-lucas',
            'status' => 'active',
            'database' => 'tenant_pharma',
            'business_type_id' => $this->pharmacyType->id,
        ]);

        $this->clothingTenant = Tenant::create([
            'id' => 'tenant-fashion',
            'name' => 'Boutique Fashion',
            'slug' => 'boutique-fashion',
            'status' => 'active',
            'database' => 'tenant_fashion',
            'business_type_id' => $this->clothingType->id,
        ]);
    }

    private function bindTenantContext(Tenant $tenant): void
    {
        tenancy()->tenant = $tenant;
        tenancy()->initialized = true;
        DB::setDefaultConnection('tenant');

        $this->user = User::firstOrCreate(
            ['email' => 'admin@test.local'],
            [
                'name' => 'Admin User',
                'password' => bcrypt('password'),
                'role' => 'owner',
                'status' => 'active',
            ]
        );
        Sanctum::actingAs($this->user);
    }

    private function createTempXlsxFile(string $prefix = 'test_'): string
    {
        $tempDir = storage_path('framework/testing');
        if (!is_dir($tempDir)) {
            mkdir($tempDir, 0777, true);
        }

        return $tempDir . DIRECTORY_SEPARATOR . $prefix . uniqid() . '.xlsx';
    }

    public function test_import_schema_endpoint_returns_business_type_and_dynamic_fields(): void
    {
        $this->bindTenantContext($this->pharmacyTenant);

        $res = $this->withoutMiddleware(InitializeTenancyFlexible::class)
            ->getJson('/api/products/import-schema');

        $res->assertStatus(200);
        $res->assertJsonPath('business_type.slug', 'farmacia');
        $res->assertJsonCount(11, 'base_fields');
        // Debe tener exactamente 3 campos activos (el 4to es inactivo)
        $res->assertJsonCount(3, 'dynamic_fields');
        $this->assertSame('active_ingredient', $res->json('dynamic_fields.0.key'));
        $this->assertSame('prescription_required', $res->json('dynamic_fields.1.key'));
        $this->assertSame('presentation', $res->json('dynamic_fields.2.key'));
    }

    public function test_download_template_generates_dynamic_columns_and_hidden_metadata_row(): void
    {
        $this->bindTenantContext($this->pharmacyTenant);

        /** @var ProductSpreadsheetService $service */
        $service = app(ProductSpreadsheetService::class);
        $response = $service->downloadTemplate('xlsx');

        $this->assertSame('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', $response->headers->get('Content-Type'));

        // Capturar stream de salida
        $tmpFile = $this->createTempXlsxFile('test_tpl_');
        $callback = $response->getCallback();
        ob_start();
        $callback();
        $content = ob_get_clean();
        file_put_contents($tmpFile, $content);

        $spreadsheet = IOFactory::load($tmpFile);
        $sheet = $spreadsheet->getSheetByName('Plantilla Productos');
        $this->assertNotNull($sheet);

        // Fila 1 encabezados: 11 base + 3 dinámicos = 14 columnas
        $col14Val = $sheet->getCell('N1')->getValue();
        $this->assertNotEmpty($col14Val);
        $this->assertSame('Presentación', $sheet->getCell('N1')->getValue());
        $this->assertSame('Principio activo *', $sheet->getCell('L1')->getValue());

        // Fila 2 metadatos ocultos
        $this->assertSame('__base:name', $sheet->getCell('B2')->getValue());
        $this->assertSame('key:active_ingredient', $sheet->getCell('L2')->getValue());
        $this->assertSame('key:presentation', $sheet->getCell('N2')->getValue());
        $this->assertFalse($sheet->getRowDimension(2)->getVisible());

        // Hoja 2 Instrucciones
        $instructions = $spreadsheet->getSheetByName('Instrucciones');
        $this->assertNotNull($instructions);

        unlink($tmpFile);
    }

    public function test_import_processes_valid_dynamic_attributes_and_creates_warehouse_stock(): void
    {
        $this->bindTenantContext($this->pharmacyTenant);
        Location::create(['name' => 'Almacén Central']);

        // Crear archivo XLSX con metadatos técnicos en fila 2
        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();

        // Row 1: Headers
        $headers = [
            'No.', 'Nombre *', 'Categoría', 'Marca', 'Unidad', 'Cantidad',
            'Precio compra', 'Precio venta', 'Stock mínimo', 'Fecha expiración', 'Código de barras',
            'Principio activo *', 'Receta obligatoria', 'Presentación'
        ];
        foreach ($headers as $i => $h) {
            $sheet->setCellValue([$i + 1, 1], $h);
        }

        // Row 2: Metadata
        $meta = [
            '__base:no', '__base:name', '__base:category', '__base:brand', '__base:unit', '__base:quantity',
            '__base:price', '__base:sale_price', '__base:min_stock', '__base:expiration_date', '__base:barcode',
            'key:active_ingredient', 'key:prescription_required', 'key:presentation'
        ];
        foreach ($meta as $i => $m) {
            $sheet->setCellValue([$i + 1, 2], $m);
        }

        // Row 3: Product data
        $row3 = [
            1, 'Amoxicilina 500mg', 'Medicamentos,Antibióticos', 'Bayer', 'Caja', 100,
            25.50, 40.00, 10, '2027-06-30', '7701234567890',
            'Amoxicilina Trihidrato', 'Sí', 'Cápsula'
        ];
        foreach ($row3 as $i => $v) {
            $sheet->setCellValue([$i + 1, 3], $v);
        }

        $tmpFile = $this->createTempXlsxFile('test_imp_');
        (new Xlsx($spreadsheet))->save($tmpFile);

        $uploaded = new UploadedFile($tmpFile, 'test_import.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, true);

        $res = $this->withoutMiddleware(InitializeTenancyFlexible::class)
            ->post('/api/products/import', [
                'file' => $uploaded,
            ]);

        $res->assertStatus(200);
        $res->assertJsonPath('success', true);
        $res->assertJsonPath('resumen.importados', 1);
        $res->assertJsonPath('resumen.no_importados', 0);

        // Verificar producto creado en base de datos
        $product = Product::where('name', 'Amoxicilina 500mg')->first();
        $this->assertNotNull($product);
        $this->assertSame('Amoxicilina Trihidrato', $product->attributes['active_ingredient']);
        $this->assertTrue($product->attributes['prescription_required']);
        $this->assertSame('Cápsula', $product->attributes['presentation']);

        // Verificar categoría jerárquica
        $category = Category::where('name', 'Antibióticos')->first();
        $this->assertNotNull($category);
        $this->assertSame($category->id, $product->category_id);

        // Verificar marca
        $brand = Brand::where('name', 'Bayer')->first();
        $this->assertNotNull($brand);
        $this->assertSame($brand->id, $product->brand_id);

        // Verificar inventario en almacén
        $wh = InventoryWarehouse::where('product_id', $product->id)->first();
        $this->assertNotNull($wh);
        $this->assertEquals(100, (float) $wh->quantity);
        $this->assertEquals(25.50, (float) $wh->price);
        $this->assertEquals(40.00, (float) $wh->sale_price);
        $this->assertSame('2027-06-30', $wh->expiration_date->format('Y-m-d'));

        @unlink($tmpFile);
    }

    public function test_import_rejects_missing_required_dynamic_field_with_detailed_error(): void
    {
        $this->bindTenantContext($this->pharmacyTenant);

        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();

        // Row 1: Headers
        $headers = ['No.', 'Nombre *', 'Categoría', 'Marca', 'Principio activo *', 'Presentación'];
        foreach ($headers as $i => $h) {
            $sheet->setCellValue([$i + 1, 1], $h);
        }
        // Row 2: Metadata
        $meta = ['__base:no', '__base:name', '__base:category', '__base:brand', 'key:active_ingredient', 'key:presentation'];
        foreach ($meta as $i => $m) {
            $sheet->setCellValue([$i + 1, 2], $m);
        }
        // Row 3: Missing active_ingredient
        $row3 = [1, 'Ibuprofeno 400mg', 'Analgésicos', 'Genfar', '', 'Tableta'];
        foreach ($row3 as $i => $v) {
            $sheet->setCellValue([$i + 1, 3], $v);
        }

        $tmpFile = $this->createTempXlsxFile('test_imp_fail_');
        (new Xlsx($spreadsheet))->save($tmpFile);

        $uploaded = new UploadedFile($tmpFile, 'test_fail.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, true);

        $res = $this->withoutMiddleware(InitializeTenancyFlexible::class)
            ->post('/api/products/import', [
                'file' => $uploaded,
            ]);

        $res->assertStatus(200);
        $res->assertJsonPath('resumen.importados', 0);
        $res->assertJsonPath('resumen.no_importados', 1);
        $this->assertStringContainsString('Principio activo', $res->json('errores.0.motivo'));

        @unlink($tmpFile);
    }

    public function test_import_rejects_invalid_select_option(): void
    {
        $this->bindTenantContext($this->pharmacyTenant);

        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();

        $headers = ['Nombre', 'Principio activo', 'Presentación'];
        foreach ($headers as $i => $h) {
            $sheet->setCellValue([$i + 1, 1], $h);
        }
        $meta = ['__base:name', 'key:active_ingredient', 'key:presentation'];
        foreach ($meta as $i => $m) {
            $sheet->setCellValue([$i + 1, 2], $m);
        }
        // Option 'Gaseosa' is not valid for presentation
        $row3 = ['Paracetamol', 'Paracetamol', 'Gaseosa'];
        foreach ($row3 as $i => $v) {
            $sheet->setCellValue([$i + 1, 3], $v);
        }

        $tmpFile = $this->createTempXlsxFile('test_imp_opt_');
        (new Xlsx($spreadsheet))->save($tmpFile);

        $uploaded = new UploadedFile($tmpFile, 'test_opt.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, true);

        $res = $this->withoutMiddleware(InitializeTenancyFlexible::class)
            ->post('/api/products/import', [
                'file' => $uploaded,
            ]);

        $res->assertStatus(200);
        $res->assertJsonPath('resumen.importados', 0);
        $res->assertJsonPath('resumen.no_importados', 1);
        $this->assertStringContainsString('no permitido para \'Presentación\'', $res->json('errores.0.motivo'));

        @unlink($tmpFile);
    }

    public function test_import_ignores_unknown_columns_without_saving_them_in_attributes(): void
    {
        $this->bindTenantContext($this->pharmacyTenant);

        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();

        // Template has an extra column 'Talla' and 'Columna_Inexistente'
        $headers = ['Nombre', 'Principio activo', 'Talla', 'Columna_Inexistente'];
        foreach ($headers as $i => $h) {
            $sheet->setCellValue([$i + 1, 1], $h);
        }
        $row2 = ['Vitamina C', 'Ácido Ascórbico', 'XL', 'Dato Basura'];
        foreach ($row2 as $i => $v) {
            $sheet->setCellValue([$i + 1, 2], $v);
        }

        $tmpFile = $this->createTempXlsxFile('test_imp_unknown_');
        (new Xlsx($spreadsheet))->save($tmpFile);

        $uploaded = new UploadedFile($tmpFile, 'test_unknown.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, true);

        $res = $this->withoutMiddleware(InitializeTenancyFlexible::class)
            ->post('/api/products/import', [
                'file' => $uploaded,
            ]);

        $res->assertStatus(200);
        $res->assertJsonPath('resumen.importados', 1);

        $product = Product::where('name', 'Vitamina C')->first();
        $this->assertNotNull($product);
        $this->assertSame('Ácido Ascórbico', $product->attributes['active_ingredient']);
        $this->assertArrayNotHasKey('Talla', $product->attributes);
        $this->assertArrayNotHasKey('Columna_Inexistente', $product->attributes);

        @unlink($tmpFile);
    }

    public function test_export_contains_active_dynamic_attributes(): void
    {
        $this->bindTenantContext($this->pharmacyTenant);

        $category = Category::create(['name' => 'Vitaminas']);
        $brand = Brand::create(['name' => 'Bayer']);

        $product = Product::create([
            'name' => 'Redoxon 2g',
            'category_id' => $category->id,
            'brand_id' => $brand->id,
            'barcode' => '7709876543210',
            'attributes' => [
                'active_ingredient' => 'Ácido Ascórbico',
                'prescription_required' => false,
                'presentation' => 'Tableta',
            ],
        ]);

        InventoryWarehouse::create([
            'product_id' => $product->id,
            'unit' => 'Tubo',
            'quantity' => 20,
            'price' => 15.00,
            'sale_price' => 25.00,
            'min_stock' => 5,
        ]);

        /** @var ProductSpreadsheetService $service */
        $service = app(ProductSpreadsheetService::class);
        $response = $service->export('xlsx');

        $tmpFile = $this->createTempXlsxFile('test_exp_');
        $callback = $response->getCallback();
        ob_start();
        $callback();
        $content = ob_get_clean();
        file_put_contents($tmpFile, $content);

        $spreadsheet = IOFactory::load($tmpFile);
        $sheet = $spreadsheet->getSheetByName('Productos');
        $this->assertNotNull($sheet);

        // Header check
        $this->assertSame('Nombre', $sheet->getCell('B1')->getValue());
        $this->assertSame('Principio activo', $sheet->getCell('L1')->getValue());
        $this->assertSame('Receta obligatoria', $sheet->getCell('M1')->getValue());
        $this->assertSame('Presentación', $sheet->getCell('N1')->getValue());

        // Row 2 values
        $this->assertSame('Redoxon 2g', $sheet->getCell('B2')->getValue());
        $this->assertSame('Ácido Ascórbico', $sheet->getCell('L2')->getValue());
        $this->assertSame('No', $sheet->getCell('M2')->getValue());
        $this->assertSame('Tableta', $sheet->getCell('N2')->getValue());

        unlink($tmpFile);
    }
}
