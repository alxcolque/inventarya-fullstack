<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('stock_movements', function (Blueprint $table) {
            $table->string('movement_type', 30)
                ->default('WAREHOUSE_TO_STORE')
                ->after('id');

            $table->foreignUuid('source_store_id')
                ->nullable()
                ->after('source_warehouse_id')
                ->constrained('stores');

            $table->index(['movement_type', 'created_at'], 'stock_movements_type_created_idx');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('stock_movements', function (Blueprint $table) {
            $table->dropIndex('stock_movements_type_created_idx');
            $table->dropForeign(['source_store_id']);
            $table->dropColumn(['movement_type', 'source_store_id']);
        });
    }
};
