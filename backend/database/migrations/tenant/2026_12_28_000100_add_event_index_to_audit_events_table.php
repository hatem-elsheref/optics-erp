<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The event filter, listed newest first and counted for the page numbers (InnoDB adds the id tiebreak).
        Schema::table('audit_events', function (Blueprint $table): void {
            $table->index(['event', 'occurred_at']);
        });
    }

    public function down(): void
    {
        Schema::table('audit_events', function (Blueprint $table): void {
            $table->dropIndex(['event', 'occurred_at']);
        });
    }
};
