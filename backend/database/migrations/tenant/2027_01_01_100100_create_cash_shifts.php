<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The cash drawer (phase 3 spec §6.1–6.2): a branch's shift, held by the cashier who opened it, counted at the close,
 * and the cash that moved in or out of the drawer during it.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cash_shifts', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            // No cascade: MySQL refuses one on a column a stored generated column reads. Branches are never deleted.
            $table->foreignUlid('branch_id')->constrained();
            $table->string('number', 40)->unique();
            $table->string('status', 8);
            // Set only while open, so the unique index allows one open shift per branch and any number of closed ones.
            $table->char('open_branch', 26)->nullable()->storedAs("if(`status` = 'open', `branch_id`, null)");
            $table->foreignUlid('holder_id')->constrained('users');
            $table->foreignUlid('opened_by')->constrained('users');
            $table->timestamp('opened_at');
            $table->decimal('opening_float', 14, 2);
            // Opening float + the sum of the shift's cash movements, kept under the shift's row lock.
            $table->decimal('expected_cash', 14, 2);
            $table->foreignUlid('closed_by')->nullable()->constrained('users');
            $table->timestamp('closed_at')->nullable();
            $table->decimal('counted_cash', 14, 2)->nullable();
            // Counted − expected: negative a shortage, positive a surplus.
            $table->decimal('difference', 14, 2)->nullable();
            $table->string('close_note', 500)->nullable();
            $table->char('client_ref', 26)->nullable()->unique();

            $table->unique('open_branch');
            $table->index(['branch_id', 'opened_at']);
            $table->index(['branch_id', 'holder_id', 'opened_at']);
        });

        Schema::create('cash_movements', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('shift_id')->constrained('cash_shifts');
            $table->foreignUlid('branch_id')->constrained();
            $table->string('type', 20);
            // Signed: + into the drawer, − out of it.
            $table->decimal('amount', 14, 2);
            $table->string('reason', 500)->nullable();
            // The document that moved the cash (an invoice, a payment, a refund); null for an expense or a hand-over.
            $table->string('source_type', 40)->nullable();
            $table->char('source_id', 26)->nullable();
            $table->foreignUlid('user_id')->nullable()->constrained();
            $table->char('client_ref', 26)->nullable()->unique();
            $table->timestamp('created_at');

            $table->index(['shift_id', 'created_at']);
            $table->index(['source_type', 'source_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cash_movements');
        Schema::dropIfExists('cash_shifts');
    }
};
