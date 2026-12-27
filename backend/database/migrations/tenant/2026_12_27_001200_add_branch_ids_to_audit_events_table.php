<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Whose branches an event about a person concerns: a person may work in several, branch_id names one.
        Schema::table('audit_events', function (Blueprint $table): void {
            $table->json('branch_ids')->nullable()->after('branch_id');
        });
    }

    public function down(): void
    {
        Schema::table('audit_events', function (Blueprint $table): void {
            $table->dropColumn('branch_ids');
        });
    }
};
