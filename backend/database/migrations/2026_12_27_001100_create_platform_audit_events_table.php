<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The tenant audit trail without its branch, with the shop instead. No foreign keys: it outlives the rows.
        Schema::create('platform_audit_events', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->dateTime('occurred_at');
            $table->ulid('actor_id')->nullable();
            $table->string('actor_name')->nullable();
            $table->string('tenant_id')->nullable();
            $table->string('event', 100);
            $table->string('severity', 10);
            $table->string('subject_type', 191)->nullable();
            $table->string('subject_id', 64)->nullable();
            $table->string('subject_label')->nullable();
            $table->bigInteger('amount_minor')->nullable();
            $table->json('data')->nullable();
            $table->string('reason')->nullable();
            $table->ulid('approved_by')->nullable();
            $table->string('ip', 45)->nullable();
            $table->string('device')->nullable();
            $table->string('request_id', 64)->nullable();

            $table->index('occurred_at');
            $table->index(['tenant_id', 'occurred_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_audit_events');
    }
};
