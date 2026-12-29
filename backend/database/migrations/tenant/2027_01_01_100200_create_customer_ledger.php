<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('customers', function (Blueprint $table): void {
            // What the customer owes the shop (negative: a credit they hold). The sum of their ledger, kept by
            // Sales\Actions\PostCustomerEntry.
            $table->decimal('balance', 14, 2)->default(0)->after('next_exam_due_on');
            $table->boolean('opening_balance_set')->default(false)->after('balance');
        });

        // The customer's account with the shop, seen from every branch. Never changed or removed: a mistake is fixed by
        // another document (a void, a return), which writes its own entry.
        Schema::create('customer_ledger', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('customer_id')->constrained();
            $table->string('type', 16);
            // Signed: positive, the customer owes more.
            $table->decimal('amount', 14, 2);
            // The balance when this entry was saved (save order); statements compute theirs by date when read.
            $table->decimal('balance_after', 14, 2);
            // Where the document was; null for an opening balance.
            $table->foreignUlid('branch_id')->nullable()->constrained();
            $table->string('source_type', 32);
            $table->char('source_id', 26);
            $table->date('occurred_on');
            $table->foreignUlid('user_id')->nullable()->constrained();
            $table->timestamp('created_at');

            // The statement's order, with the amount so sums before a date or a page read the index alone.
            $table->index(['customer_id', 'occurred_on', 'created_at', 'id', 'amount'], 'customer_ledger_statement_index');
            $table->index(['source_type', 'source_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('customer_ledger');

        Schema::table('customers', function (Blueprint $table): void {
            $table->dropColumn(['balance', 'opening_balance_set']);
        });
    }
};
