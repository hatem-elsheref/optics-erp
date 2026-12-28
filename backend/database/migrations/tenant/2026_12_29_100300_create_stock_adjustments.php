<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Opening stock, count corrections and damage. Never changed or removed: a mistake is another adjustment.
        Schema::create('stock_adjustments', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('branch_id')->constrained();
            $table->string('number', 40)->unique();
            $table->string('reason', 20);
            // The document's date as the person gave it; the movements take the moment of saving.
            $table->date('adjusted_on');
            $table->text('note')->nullable();
            $table->foreignUlid('user_id')->constrained();
            $table->timestamp('created_at');

            $table->index(['branch_id', 'created_at']);
        });

        Schema::create('stock_adjustment_lines', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('adjustment_id')->constrained('stock_adjustments');
            $table->foreignUlid('variant_id')->constrained('product_variants');
            // Signed: negative goes out.
            $table->integer('quantity');
            // What came in cost; null on the way out.
            $table->decimal('unit_cost', 14, 4)->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_adjustment_lines');
        Schema::dropIfExists('stock_adjustments');
    }
};
