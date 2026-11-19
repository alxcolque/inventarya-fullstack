<?php

namespace Tests\Feature;

use App\Http\Controllers\StockMovementController;
use App\Http\Middleware\CheckRole;
use App\Models\Category;
use App\Models\InventoryStore;
use App\Models\InventoryWarehouse;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\StockMovementItem;
use App\Models\Store;
use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class StockLogisticsTest extends TestCase
{
    private User $owner;

    private User $admin;

    private User $staff;

    private Store $storeA;

    private Store $storeB;

    private Product $product;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'database.connections.logistics_testing' => [
                'driver' => 'sqlite',
                'database' => ':memory:',
                'prefix' => '',
            ],
            'database.default' => 'logistics_testing',
            'database.connections.tenant' => config('database.connections.logistics_testing'),
        ]);
        DB::purge('logistics_testing');
        DB::purge('tenant');

        $this->createSchema();
        $this->seedFixtures();
        $this->registerTestRoutes();
    }

    private function createSchema(): void
    {
        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('email')->unique();
            $table->string('password');
            $table->string('role')->default('owner');
            $table->string('status')->default('active');
            $table->uuid('store_id')->nullable();
            $table->timestamps();
        });

        Schema::create('stores', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name');
            $table->string('slug')->unique();
            $table->timestamps();
        });

        Schema::create('categories', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('slug')->nullable();
            $table->string('color', 20)->default('#6366f1');
            $table->timestamps();
        });

        Schema::create('brands', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('slug')->nullable();
            $table->timestamps();
        });

        Schema::create('products', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name');
            $table->string('slug')->nullable();
            $table->string('sku')->nullable();
            $table->foreignId('category_id')->nullable();
            $table->foreignId('brand_id')->nullable();
            $table->json('attributes')->default('{}');
            $table->timestamps();
        });

        Schema::create('inventory_warehouses', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('product_id');
            $table->unsignedBigInteger('supplier_id')->nullable();
            $table->decimal('quantity', 10, 3)->default(0);
            $table->double('price')->default(0);
            $table->double('sale_price')->default(0);
            $table->timestamp('restock_date')->nullable();
            $table->decimal('stock_quantity', 10, 3)->default(0);
            $table->decimal('min_stock', 10, 3)->default(0);
            $table->date('expiration_date')->nullable();
            $table->string('unit', 50)->default('Unidad');
            $table->unsignedBigInteger('location_id')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();
        });

        Schema::create('inventory_stores', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('product_id');
            $table->foreignUuid('store_id');
            $table->decimal('quantity', 10, 3)->default(0);
            $table->double('price')->default(0);
            $table->double('sale_price')->default(0);
            $table->timestamp('restock_date')->nullable();
            $table->decimal('stock_quantity', 10, 3)->default(0);
            $table->decimal('min_stock', 10, 3)->default(0);
            $table->string('unit', 50)->default('Unidad');
            $table->date('expiration_date')->nullable();
            $table->unsignedBigInteger('location_id')->nullable();
            $table->json('metadata')->nullable();
            $table->boolean('is_public')->default(true);
            $table->timestamps();
        });

        Schema::create('stock_movements', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('movement_type', 30)->default('WAREHOUSE_TO_STORE');
            $table->uuid('source_warehouse_id')->nullable();
            $table->foreignUuid('source_store_id')->nullable();
            $table->foreignUuid('destination_store_id')->nullable();
            $table->foreignId('user_id');
            $table->string('document_type', 50)->default('Guía de Remisión');
            $table->string('document_number', 100)->unique();
            $table->string('status', 30)->default('in_transit');
            $table->text('notes')->nullable();
            $table->timestamp('shipped_at')->nullable();
            $table->timestamp('received_at')->nullable();
            $table->timestamps();
        });

        Schema::create('stock_movement_items', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('stock_movement_id');
            $table->foreignUuid('product_id');
            $table->decimal('quantity', 10, 2)->default(0);
            $table->double('cost_price')->default(0);
            $table->double('sale_price')->default(0);
            $table->string('unit', 50)->nullable();
            $table->decimal('min_stock', 10, 2)->default(0);
            $table->date('expiration_date')->nullable();
            $table->timestamps();
        });
    }

    private function seedFixtures(): void
    {
        $this->owner = User::create([
            'name' => 'Owner User',
            'email' => 'owner@test.local',
            'password' => bcrypt('secret'),
            'role' => 'owner',
            'status' => 'active',
        ]);

        $this->admin = User::create([
            'name' => 'Admin User',
            'email' => 'admin@test.local',
            'password' => bcrypt('secret'),
            'role' => 'admin',
            'status' => 'active',
        ]);

        $this->storeA = Store::create(['name' => 'Sucursal Central', 'slug' => 'sucursal-central']);
        $this->storeB = Store::create(['name' => 'Sucursal Norte', 'slug' => 'sucursal-norte']);

        $this->staff = User::create([
            'name' => 'Staff User',
            'email' => 'staff@test.local',
            'password' => bcrypt('secret'),
            'role' => 'staff',
            'status' => 'active',
            'store_id' => $this->storeA->id,
        ]);

        $cat = Category::create(['name' => 'Bebidas', 'slug' => 'bebidas']);
        $this->product = Product::create([
            'name' => 'Coca Cola 2L',
            'slug' => 'coca-cola-2l',
            'category_id' => $cat->id,
        ]);
    }

    private function registerTestRoutes(): void
    {
        Route::prefix('testing')->group(function () {
            Route::get('/stock-movements', [StockMovementController::class, 'index']);
            Route::post('/stock-movements', [StockMovementController::class, 'store']);
            Route::post('/stock-movements/store-to-warehouse', [StockMovementController::class, 'storeToWarehouse'])
                ->middleware([CheckRole::class.':inventory:return-to-warehouse']);
            Route::post('/stock-movements/{id}/return', [StockMovementController::class, 'returnMovement']);
            Route::post('/stock-movements/{id}/receive', [StockMovementController::class, 'receiveMovement']);
        });
    }

    public function test_warehouse_to_store_distribution_receive_and_reject_flows(): void
    {
        Sanctum::actingAs($this->owner);

        $wh = InventoryWarehouse::create([
            'product_id' => $this->product->id,
            'quantity' => 50,
            'stock_quantity' => 50,
            'price' => 10,
            'sale_price' => 15,
            'unit' => 'Unidad',
        ]);

        // 1. Insufficient stock fails and keeps warehouse intact
        $insufficient = $this->postJson('/testing/stock-movements', [
            'destination_store_id' => $this->storeA->id,
            'items' => [[
                'product_id' => $this->product->id,
                'inventory_id' => $wh->id,
                'quantity' => 60,
            ]],
        ]);
        $insufficient->assertStatus(400);
        $this->assertEquals(50, (float) $wh->fresh()->stock_quantity);

        // 2. Sufficient stock creates in_transit movement and decrements warehouse
        $dispatch = $this->postJson('/testing/stock-movements', [
            'destination_store_id' => $this->storeA->id,
            'notes' => 'Reposición semanal',
            'items' => [[
                'product_id' => $this->product->id,
                'inventory_id' => $wh->id,
                'quantity' => 20,
                'sale_price' => 15,
            ]],
        ]);
        $dispatch->assertStatus(201)
            ->assertJsonPath('movement.movement_type', StockMovement::TYPE_WAREHOUSE_TO_STORE)
            ->assertJsonPath('movement.status', 'in_transit');

        $movementId = $dispatch->json('movement.id');
        $this->assertStringStartsWith('GR-', $dispatch->json('movement.document_number'));
        $this->assertEquals(30, (float) $wh->fresh()->stock_quantity);

        // 3. Receive increments store stock and completes movement
        $receive = $this->postJson("/testing/stock-movements/{$movementId}/receive");
        $receive->assertStatus(200)->assertJsonPath('movement.status', 'completed');

        $invStore = InventoryStore::where('product_id', $this->product->id)
            ->where('store_id', $this->storeA->id)
            ->first();
        $this->assertNotNull($invStore);
        $this->assertEquals(20, (float) $invStore->stock_quantity);

        // 4. Duplicate receive is rejected and does NOT duplicate stock
        $dupReceive = $this->postJson("/testing/stock-movements/{$movementId}/receive");
        $dupReceive->assertStatus(400);
        $this->assertEquals(20, (float) $invStore->fresh()->stock_quantity);

        // 5. Rejected in_transit shipment returns stock to warehouse
        $dispatch2 = $this->postJson('/testing/stock-movements', [
            'destination_store_id' => $this->storeA->id,
            'items' => [[
                'product_id' => $this->product->id,
                'inventory_id' => $wh->id,
                'quantity' => 10,
            ]],
        ]);
        $dispatch2->assertStatus(201);
        $this->assertEquals(20, (float) $wh->fresh()->stock_quantity);

        $movement2Id = $dispatch2->json('movement.id');
        $reject = $this->postJson("/testing/stock-movements/{$movement2Id}/return", [
            'reason' => 'Pedido cancelado',
        ]);
        $reject->assertStatus(200)->assertJsonPath('movement.status', 'returned');
        $this->assertEquals(30, (float) $wh->fresh()->stock_quantity);
    }

    public function test_store_to_warehouse_return_creates_audit_history_and_preserves_units(): void
    {
        Sanctum::actingAs($this->admin);

        $whUnit = InventoryWarehouse::create([
            'product_id' => $this->product->id,
            'quantity' => 15,
            'stock_quantity' => 15,
            'price' => 10,
            'sale_price' => 15,
            'unit' => 'Unidad',
            'expiration_date' => '2027-06-30',
        ]);

        $invUnit = InventoryStore::create([
            'product_id' => $this->product->id,
            'store_id' => $this->storeA->id,
            'quantity' => 30,
            'stock_quantity' => 30,
            'price' => 10,
            'sale_price' => 15,
            'unit' => 'Unidad',
            'expiration_date' => '2027-06-30',
        ]);

        $invBox = InventoryStore::create([
            'product_id' => $this->product->id,
            'store_id' => $this->storeA->id,
            'quantity' => 4,
            'stock_quantity' => 4,
            'price' => 110,
            'sale_price' => 150,
            'unit' => 'Caja x12',
        ]);

        $res = $this->postJson('/testing/stock-movements/store-to-warehouse', [
            'source_store_id' => $this->storeA->id,
            'notes' => 'Excedente temporada',
            'items' => [
                ['inventory_store_id' => $invUnit->id, 'quantity' => 10],
                ['inventory_store_id' => $invBox->id, 'quantity' => 2],
            ],
        ]);

        $res->assertStatus(201)
            ->assertJsonPath('movement.movement_type', StockMovement::TYPE_STORE_TO_WAREHOUSE)
            ->assertJsonPath('movement.source_store_id', $this->storeA->id)
            ->assertJsonPath('movement.destination_store_id', null)
            ->assertJsonPath('movement.user_id', $this->admin->id)
            ->assertJsonPath('movement.status', 'completed')
            ->assertJsonPath('movement.notes', 'Excedente temporada');

        $this->assertStringStartsWith('DEV-', $res->json('movement.document_number'));

        // Store stock_quantity decreases while historical quantity remains intact
        $this->assertEquals(20, (float) $invUnit->fresh()->stock_quantity);
        $this->assertEquals(30, (float) $invUnit->fresh()->quantity);
        $this->assertEquals(2, (float) $invBox->fresh()->stock_quantity);

        // Matching warehouse record increments without mixing Caja x12 into Unidad
        $this->assertEquals(25, (float) $whUnit->fresh()->stock_quantity);
        $whBox = InventoryWarehouse::where('product_id', $this->product->id)
            ->where('unit', 'Caja x12')
            ->first();
        $this->assertNotNull($whBox);
        $this->assertEquals(2, (float) $whBox->stock_quantity);

        // Movement items recorded
        $this->assertCount(2, StockMovementItem::where('stock_movement_id', $res->json('movement.id'))->get());
    }

    public function test_store_to_warehouse_validation_rollback_and_permissions(): void
    {
        $wh = InventoryWarehouse::create([
            'product_id' => $this->product->id,
            'quantity' => 10,
            'stock_quantity' => 10,
            'price' => 10,
            'sale_price' => 15,
            'unit' => 'Unidad',
        ]);

        $invA = InventoryStore::create([
            'product_id' => $this->product->id,
            'store_id' => $this->storeA->id,
            'quantity' => 5,
            'stock_quantity' => 5,
            'price' => 10,
            'sale_price' => 15,
            'unit' => 'Unidad',
        ]);

        $invB = InventoryStore::create([
            'product_id' => $this->product->id,
            'store_id' => $this->storeB->id,
            'quantity' => 8,
            'stock_quantity' => 8,
            'price' => 10,
            'sale_price' => 15,
            'unit' => 'Unidad',
        ]);

        // Staff lacks inventory:return-to-warehouse permission -> 403
        Sanctum::actingAs($this->staff);
        $this->postJson('/testing/stock-movements/store-to-warehouse', [
            'source_store_id' => $this->storeA->id,
            'items' => [['inventory_store_id' => $invA->id, 'quantity' => 1]],
        ])->assertStatus(403);

        Sanctum::actingAs($this->owner);

        // Reject quantity > stock
        $this->postJson('/testing/stock-movements/store-to-warehouse', [
            'source_store_id' => $this->storeA->id,
            'items' => [['inventory_store_id' => $invA->id, 'quantity' => 8]],
        ])->assertStatus(422);

        // Reject quantity 0 and negative
        $this->postJson('/testing/stock-movements/store-to-warehouse', [
            'source_store_id' => $this->storeA->id,
            'items' => [['inventory_store_id' => $invA->id, 'quantity' => 0]],
        ])->assertStatus(422);

        $this->postJson('/testing/stock-movements/store-to-warehouse', [
            'source_store_id' => $this->storeA->id,
            'items' => [['inventory_store_id' => $invA->id, 'quantity' => -2]],
        ])->assertStatus(422);

        // Reject inventory belonging to another store + verify full rollback when second item fails
        $this->postJson('/testing/stock-movements/store-to-warehouse', [
            'source_store_id' => $this->storeA->id,
            'items' => [
                ['inventory_store_id' => $invA->id, 'quantity' => 2],
                ['inventory_store_id' => $invB->id, 'quantity' => 2],
            ],
        ])->assertStatus(422);

        $this->assertEquals(5, (float) $invA->fresh()->stock_quantity);
        $this->assertEquals(8, (float) $invB->fresh()->stock_quantity);
        $this->assertEquals(10, (float) $wh->fresh()->stock_quantity);
        $this->assertSame(0, StockMovement::count());
    }

    public function test_store_to_store_direct_transfer_is_prohibited_and_requires_warehouse_hub(): void
    {
        Sanctum::actingAs($this->owner);

        $wh = InventoryWarehouse::create([
            'product_id' => $this->product->id,
            'quantity' => 0,
            'stock_quantity' => 0,
            'price' => 10,
            'sale_price' => 15,
            'unit' => 'Unidad',
        ]);

        $invA = InventoryStore::create([
            'product_id' => $this->product->id,
            'store_id' => $this->storeA->id,
            'quantity' => 12,
            'stock_quantity' => 12,
            'price' => 10,
            'sale_price' => 15,
            'unit' => 'Unidad',
        ]);

        // Distribution cannot accept source_store_id
        $this->postJson('/testing/stock-movements', [
            'source_store_id' => $this->storeA->id,
            'destination_store_id' => $this->storeB->id,
            'items' => [['product_id' => $this->product->id, 'quantity' => 5]],
        ])->assertStatus(422);

        // Return cannot accept destination_store_id
        $this->postJson('/testing/stock-movements/store-to-warehouse', [
            'source_store_id' => $this->storeA->id,
            'destination_store_id' => $this->storeB->id,
            'items' => [['inventory_store_id' => $invA->id, 'quantity' => 5]],
        ])->assertStatus(422);

        // Allowed path: Sucursal A -> Almacén -> Sucursal B
        $this->postJson('/testing/stock-movements/store-to-warehouse', [
            'source_store_id' => $this->storeA->id,
            'items' => [['inventory_store_id' => $invA->id, 'quantity' => 5]],
        ])->assertStatus(201);

        $this->assertEquals(7, (float) $invA->fresh()->stock_quantity);
        $this->assertEquals(5, (float) $wh->fresh()->stock_quantity);

        $this->postJson('/testing/stock-movements', [
            'destination_store_id' => $this->storeB->id,
            'direct_to_store' => true,
            'items' => [[
                'product_id' => $this->product->id,
                'inventory_id' => $wh->id,
                'quantity' => 5,
            ]],
        ])->assertStatus(201)->assertJsonPath('movement.status', 'completed');

        $this->assertEquals(0, (float) $wh->fresh()->stock_quantity);
        $invB = InventoryStore::where('product_id', $this->product->id)
            ->where('store_id', $this->storeB->id)
            ->first();
        $this->assertNotNull($invB);
        $this->assertEquals(5, (float) $invB->stock_quantity);
    }
}
