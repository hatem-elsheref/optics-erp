<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Goods received from a supplier into a branch (spec §7.8). A draft has no number and moves nothing; posting
        // numbers it and moves stock and the supplier's account; a mistake is voided, never edited.
        Schema::create('goods_receipts', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('branch_id')->constrained();
            $table->foreignUlid('supplier_id')->constrained();
            // Given at posting: GRN-<BRANCH>-<year of received_on>-000001.
            $table->string('number', 40)->nullable()->unique();
            $table->string('supplier_invoice_no', 60)->nullable();
            $table->date('supplier_invoice_date')->nullable();
            $table->date('received_on');
            $table->string('status', 8);
            $table->decimal('subtotal', 14, 2);
            $table->decimal('discount', 14, 2)->default(0);
            $table->decimal('tax', 14, 2)->default(0);
            $table->decimal('total', 14, 2);
            // The sum of its payment allocations, kept by AllocatePayments and VoidReceipt under the supplier lock.
            $table->decimal('paid', 14, 2)->default(0);
            $table->text('note')->nullable();
            $table->foreignUlid('user_id')->constrained();
            $table->foreignUlid('posted_by')->nullable()->constrained('users');
            $table->timestamp('posted_at')->nullable();
            $table->foreignUlid('voided_by')->nullable()->constrained('users');
            $table->timestamp('voided_at')->nullable();
            $table->string('void_reason', 500)->nullable();
            $table->timestamps();

            $table->index(['branch_id', 'status', 'received_on']);
            $table->index(['supplier_id', 'status', 'received_on']);
        });

        // A draft's lines are replaced as it is edited; once posted they never change.
        Schema::create('goods_receipt_lines', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('goods_receipt_id')->constrained();
            $table->foreignUlid('variant_id')->constrained('product_variants');
            $table->integer('quantity');
            // Before tax and before the header discount, per unit (lenses per piece, contacts per box).
            $table->decimal('unit_cost', 14, 4);
            // quantity × unit_cost, to the piaster.
            $table->decimal('line_total', 14, 2);
            // The cost the goods came in at: unit_cost less its share of the header discount. Set at posting.
            $table->decimal('net_unit_cost', 14, 4)->nullable();
        });

        // Payments to suppliers (spec §7.10, without goods_receipt_id: allocations replace it, §16.3). Written by
        // Task 5's RecordPayment; here so that posting a receipt can take what earlier payments left unallocated.
        Schema::create('supplier_payments', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('branch_id')->constrained();
            $table->string('number', 40)->unique();
            $table->foreignUlid('supplier_id')->constrained();
            $table->decimal('amount', 14, 2);
            $table->string('method', 16);
            $table->string('reference', 120)->nullable();
            $table->string('cheque_no', 60)->nullable();
            $table->date('cheque_due_on')->nullable();
            $table->date('paid_on');
            $table->text('note')->nullable();
            $table->string('status', 8);
            $table->foreignUlid('user_id')->nullable()->constrained();
            $table->foreignUlid('voided_by')->nullable()->constrained('users');
            $table->timestamp('voided_at')->nullable();
            $table->string('void_reason', 500)->nullable();
            $table->timestamp('created_at');

            $table->index(['supplier_id', 'status', 'paid_on']);
            $table->index(['branch_id', 'paid_on']);
        });

        // How much of a payment went to which receipt. Released (deleted) when either is voided.
        Schema::create('supplier_payment_allocations', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('payment_id')->constrained('supplier_payments');
            $table->foreignUlid('goods_receipt_id')->constrained();
            $table->decimal('amount', 14, 2);
            $table->timestamp('created_at');

            $table->unique(['payment_id', 'goods_receipt_id']);
            $table->index('goods_receipt_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('supplier_payment_allocations');
        Schema::dropIfExists('supplier_payments');
        Schema::dropIfExists('goods_receipt_lines');
        Schema::dropIfExists('goods_receipts');
    }
};
