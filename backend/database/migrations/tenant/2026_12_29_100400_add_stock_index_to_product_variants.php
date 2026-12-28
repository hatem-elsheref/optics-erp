<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The variants a branch should keep are counted and listed from their products: answered from the index alone.
        Schema::table('product_variants', function (Blueprint $table): void {
            $table->index(['product_id', 'archived_at', 'reorder_point'], 'product_variants_kept_index');
        });
    }

    public function down(): void
    {
        Schema::table('product_variants', function (Blueprint $table): void {
            $table->dropIndex('product_variants_kept_index');
        });
    }
};
