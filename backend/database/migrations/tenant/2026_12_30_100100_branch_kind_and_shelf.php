<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Shop (sells and records prescriptions) or warehouse (holds stock only). Existing branches are shops.
        Schema::table('branches', function (Blueprint $table): void {
            $table->string('kind', 16)->default('shop')->after('name');
        });

        // Where a variant sits in this branch, as the shop words it ("درج 3").
        Schema::table('stock_levels', function (Blueprint $table): void {
            $table->string('location', 40)->nullable()->after('reorder_point');
            $table->index(['branch_id', 'location']);
        });
    }

    public function down(): void
    {
        Schema::table('stock_levels', function (Blueprint $table): void {
            // The index first: the foreign key on branch_id still has the primary key.
            $table->dropIndex(['branch_id', 'location']);
            $table->dropColumn('location');
        });
        Schema::table('branches', fn (Blueprint $table) => $table->dropColumn('kind'));
    }
};
