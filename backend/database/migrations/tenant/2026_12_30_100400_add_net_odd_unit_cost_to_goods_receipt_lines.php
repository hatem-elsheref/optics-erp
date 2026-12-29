<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** A posted line's odd unit: the one unit that takes what the discount spread left over, so stock = owed exactly. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('goods_receipt_lines', function (Blueprint $table): void {
            $table->decimal('net_odd_unit_cost', 14, 4)->nullable()->after('net_unit_cost');
        });
    }

    public function down(): void
    {
        Schema::table('goods_receipt_lines', function (Blueprint $table): void {
            $table->dropColumn('net_odd_unit_cost');
        });
    }
};
