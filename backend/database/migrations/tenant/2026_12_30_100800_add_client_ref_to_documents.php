<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A ULID the SPA makes once per form (`client_ref`): a retry of the same payment, return or transfer finds the one
 * already recorded instead of recording it twice. Unique in each table; null for documents written without one.
 */
return new class extends Migration
{
    private const TABLES = ['supplier_payments', 'supplier_returns', 'stock_transfers'];

    public function up(): void
    {
        foreach (self::TABLES as $name) {
            Schema::table($name, function (Blueprint $table): void {
                $table->char('client_ref', 26)->nullable()->unique();
            });
        }
    }

    public function down(): void
    {
        foreach (self::TABLES as $name) {
            Schema::table($name, function (Blueprint $table): void {
                $table->dropUnique(['client_ref']);
                $table->dropColumn('client_ref');
            });
        }
    }
};
