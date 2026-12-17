<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('inventory_stores', function (Blueprint $table) {
            $table->index(['store_id', 'created_at', 'id'], 'inv_stores_store_created_id_idx');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('inventory_stores', function (Blueprint $table) {
            $table->dropIndex('inv_stores_store_created_id_idx');
        });
    }
};
