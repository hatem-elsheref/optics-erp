<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Sales invoices (phase 3 spec §6.3): posted once from the SPA's cart, never edited. Afterwards only what payments and
 * returns maintain changes: the header's `paid`, `returned` and `status`, a line's `returned_quantity`.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sales_invoices', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('branch_id')->constrained();
            // INV-<BRANCH>-<year of sold_on>-000001, given at posting.
            $table->string('number', 40)->unique();
            // Null: a walk-in, who pays in full at posting.
            $table->foreignUlid('customer_id')->nullable()->constrained();
            $table->foreignUlid('shift_id')->constrained('cash_shifts');
            // The business date (Africa/Cairo), never in the future.
            $table->date('sold_on');
            $table->foreignUlid('sold_by')->constrained('users');
            // Prices include VAT. subtotal = Σ line gross; total = subtotal − discount = Σ line net; vat = Σ line VAT.
            $table->decimal('subtotal', 14, 2);
            $table->decimal('discount', 14, 2)->default(0);
            $table->decimal('vat', 14, 2);
            $table->decimal('total', 14, 2);
            // The sum of its payment allocations, kept under the customer's lock.
            $table->decimal('paid', 14, 2)->default(0);
            // The value of its returns, kept by the return Action.
            $table->decimal('returned', 14, 2)->default(0);
            $table->string('status', 10);
            $table->string('note', 500)->nullable();
            $table->char('client_ref', 26)->nullable()->unique();
            $table->timestamps();

            $table->index(['branch_id', 'sold_on']);
            // A customer's open invoices, oldest first (payment allocation), and their invoice history.
            $table->index(['customer_id', 'status', 'sold_on']);
            $table->index('shift_id');
        });

        Schema::create('sales_invoice_lines', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('sales_invoice_id')->constrained();
            $table->string('type', 12);
            // A product line's variant; a lens order's product (part B); neither for a service.
            $table->foreignUlid('variant_id')->nullable()->constrained('product_variants');
            $table->foreignUlid('product_id')->nullable()->constrained();
            // The service's wording, or the product's name as sold.
            $table->string('description', 255);
            // More than zero; pairs for a lens order.
            $table->integer('quantity');
            // VAT included, from the catalog unless the seller overrode it.
            $table->decimal('unit_price', 14, 2);
            $table->boolean('price_overridden')->default(false);
            // Its part of the header discount, by value, exact to the piaster (Sales\Support\PriceInvoice).
            $table->decimal('discount_share', 14, 2)->default(0);
            // unit_price × quantity − discount_share.
            $table->decimal('net_total', 14, 2);
            // The product's rate at the sale, and the VAT inside net_total.
            $table->decimal('vat_rate', 5, 2);
            $table->decimal('vat', 14, 2);
            // Stocked lines: the branch's average when sold (from the sale movement). Shown only with costs.view.
            $table->decimal('unit_cost', 14, 4)->nullable();
            $table->integer('returned_quantity')->default(0);

            $table->index('variant_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sales_invoice_lines');
        Schema::dropIfExists('sales_invoices');
    }
};
