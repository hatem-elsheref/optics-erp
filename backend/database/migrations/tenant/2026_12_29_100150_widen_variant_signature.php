<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // A colour name and code at their longest, escaped, outgrow 191. The unique index and the collation stay.
        Schema::table('product_variants', function (Blueprint $table): void {
            $table->string('signature', 255)->collation('utf8mb4_bin')->change();
        });
    }

    public function down(): void
    {
        Schema::table('product_variants', function (Blueprint $table): void {
            $table->string('signature', 191)->collation('utf8mb4_bin')->change();
        });
    }
};
