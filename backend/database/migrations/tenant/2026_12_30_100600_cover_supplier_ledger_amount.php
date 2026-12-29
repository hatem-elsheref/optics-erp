<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A statement adds up the amounts before a date or a page: with `amount` in the order index that sum is read from the
 * index alone. The new index is added first: the supplier foreign key needs one at all times.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('supplier_ledger', function (Blueprint $table): void {
            $table->index(['supplier_id', 'occurred_on', 'created_at', 'id', 'amount'], 'supplier_ledger_statement_index');
        });
        Schema::table('supplier_ledger', function (Blueprint $table): void {
            $table->dropIndex(['supplier_id', 'occurred_on', 'created_at', 'id']);
        });
    }

    public function down(): void
    {
        Schema::table('supplier_ledger', function (Blueprint $table): void {
            $table->index(['supplier_id', 'occurred_on', 'created_at', 'id']);
        });
        Schema::table('supplier_ledger', function (Blueprint $table): void {
            $table->dropIndex('supplier_ledger_statement_index');
        });
    }
};
