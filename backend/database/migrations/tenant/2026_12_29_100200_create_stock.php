<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // What each branch holds now. Written only by MoveStock, which locks a row before changing it.
        Schema::create('stock_levels', function (Blueprint $table): void {
            $table->foreignUlid('branch_id')->constrained();
            $table->foreignUlid('variant_id')->constrained('product_variants');
            $table->integer('quantity')->default(0);
            $table->decimal('avg_cost', 14, 4)->default('0.0000');
            // The branch's own, over the variant's and the product's.
            $table->unsignedInteger('reorder_point')->nullable();
            $table->timestamp('updated_at')->nullable();

            // The primary key, not a unique index: an upsert on an existing row then locks that row alone, not the
            // gap before it.
            $table->primary(['branch_id', 'variant_id']);
        });

        DB::statement('ALTER TABLE stock_levels ADD CONSTRAINT stock_levels_quantity_check CHECK (quantity >= 0)');

        // Every change to a level, never changed or removed after insert.
        Schema::create('stock_movements', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('branch_id')->constrained();
            $table->foreignUlid('variant_id')->constrained('product_variants');
            $table->string('type', 16);
            // Signed: negative goes out.
            $table->integer('quantity');
            $table->decimal('unit_cost', 14, 4);
            $table->integer('quantity_after');
            $table->decimal('avg_cost_after', 14, 4);
            // The document that moved it.
            $table->string('source_type', 40);
            $table->ulid('source_id');
            $table->text('note')->nullable();
            $table->foreignUlid('user_id')->nullable()->constrained();
            $table->timestamp('occurred_at');
            $table->timestamp('created_at');

            $table->index(['variant_id', 'occurred_at']);
            $table->index(['branch_id', 'occurred_at']);
            $table->index(['source_type', 'source_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_movements');
        Schema::dropIfExists('stock_levels');
    }
};
