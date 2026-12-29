<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Goods sent back to a supplier (spec §7.9, §15.3), and what linked returns take off a receipt. Payments and their
 * allocations were created with the receipts (2026_12_30_100300).
 */
return new class extends Migration
{
    public function up(): void
    {
        // Immutable once saved: a mistake is corrected by another document, never by an edit.
        Schema::create('supplier_returns', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('branch_id')->constrained();
            // SR-<BRANCH>-<year of returned_on>-000001.
            $table->string('number', 40)->unique();
            $table->foreignUlid('supplier_id')->constrained();
            // Linked: the goods came on this posted receipt of the same supplier and branch, valued as they came in.
            $table->foreignUlid('goods_receipt_id')->nullable()->constrained();
            $table->date('returned_on');
            $table->string('reason', 500);
            // What the goods were worth in stock (Σ quantity × cost), exactly.
            $table->decimal('value', 18, 4);
            // Entered on an unlinked return; null on a linked one, whose tax is the receipt's in proportion.
            $table->decimal('tax', 14, 2)->nullable();
            // What it takes off the supplier's balance (a `return` ledger entry of −total).
            $table->decimal('total', 14, 2);
            $table->foreignUlid('user_id')->nullable()->constrained();
            $table->timestamp('created_at');

            $table->index(['supplier_id', 'returned_on']);
            $table->index(['branch_id', 'returned_on']);
            $table->index('goods_receipt_id');
        });

        Schema::create('supplier_return_lines', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('supplier_return_id')->constrained();
            // Linked returns: the receipt line the units came on (what is left to return is counted from these).
            $table->foreignUlid('goods_receipt_line_id')->nullable()->constrained();
            $table->foreignUlid('variant_id')->constrained('product_variants');
            $table->integer('quantity');
            $table->decimal('unit_cost', 14, 4);
            // When set, one of the units (the receipt line's odd unit, returned last) went at this cost instead.
            $table->decimal('odd_unit_cost', 14, 4)->nullable();
            // quantity × unit_cost, with the odd unit at its own cost: exactly what left the stock.
            $table->decimal('value', 18, 4);

            $table->index('goods_receipt_line_id');
        });

        // The sum of the totals of the returns linked to it, kept by RecordSupplierReturn under the receipt's lock:
        // what is left to pay is total − paid − returned.
        Schema::table('goods_receipts', function (Blueprint $table): void {
            $table->decimal('returned', 14, 2)->default(0)->after('paid');
        });
    }

    public function down(): void
    {
        Schema::table('goods_receipts', function (Blueprint $table): void {
            $table->dropColumn('returned');
        });
        Schema::dropIfExists('supplier_return_lines');
        Schema::dropIfExists('supplier_returns');
    }
};
