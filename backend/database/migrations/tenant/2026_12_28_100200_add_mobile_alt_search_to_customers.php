<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The alternative number is searched and looked up like the main one.
        Schema::table('customers', function (Blueprint $table): void {
            $table->string('mobile_alt_search', 20)->nullable()->index()->after('mobile_alt');
        });
    }

    public function down(): void
    {
        Schema::table('customers', function (Blueprint $table): void {
            $table->dropIndex(['mobile_alt_search']);
            $table->dropColumn('mobile_alt_search');
        });
    }
};
