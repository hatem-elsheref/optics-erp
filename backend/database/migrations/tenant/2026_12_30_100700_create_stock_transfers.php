<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Goods sent from one branch to another (spec §17.3): taken out of the source when sent, into the destination when
 * received, back into the source if cancelled. In transit they belong to neither branch's quantity.
 */
return new class extends Migration
{
    public function up(): void
    {
        // The header changes only by its status steps (sent → received | cancelled), each by its action.
        Schema::create('stock_transfers', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            // TR-<FROM BRANCH>-<year of the sending day in Cairo>-000001.
            $table->string('number', 40)->unique();
            $table->foreignUlid('from_branch_id')->constrained('branches');
            $table->foreignUlid('to_branch_id')->constrained('branches');
            $table->string('status', 12);
            $table->text('note')->nullable();
            $table->foreignUlid('sent_by')->constrained('users');
            $table->timestamp('sent_at');
            $table->foreignUlid('received_by')->nullable()->constrained('users');
            $table->timestamp('received_at')->nullable();
            $table->foreignUlid('cancelled_by')->nullable()->constrained('users');
            $table->timestamp('cancelled_at')->nullable();
            $table->timestamp('created_at');

            // Each branch's lists (out and in, by status, newest first) and what is on its way to it.
            $table->index(['from_branch_id', 'status', 'created_at']);
            $table->index(['to_branch_id', 'status', 'created_at']);
        });

        DB::statement('ALTER TABLE stock_transfers ADD CONSTRAINT stock_transfers_branches_check CHECK (from_branch_id <> to_branch_id)');

        // Never changed once written.
        Schema::create('stock_transfer_lines', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('stock_transfer_id')->constrained();
            $table->foreignUlid('variant_id')->constrained('product_variants');
            $table->integer('quantity');
            // The source's average when it was sent: what it arrives (or comes back) at.
            $table->decimal('unit_cost', 14, 4);
        });

        DB::statement('ALTER TABLE stock_transfer_lines ADD CONSTRAINT stock_transfer_lines_quantity_check CHECK (quantity > 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_transfer_lines');
        Schema::dropIfExists('stock_transfers');
    }
};
