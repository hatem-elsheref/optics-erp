<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // No foreign keys: the trail keeps what happened, whatever later becomes of the rows it names.
        Schema::create('audit_events', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->dateTime('occurred_at');
            $table->ulid('actor_id')->nullable();
            $table->string('actor_name')->nullable();
            $table->ulid('branch_id')->nullable();
            $table->string('event', 100);
            $table->string('severity', 10);
            $table->string('subject_type', 191)->nullable();
            // Wider than a ULID: not every subject need have one.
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
            $table->index(['branch_id', 'occurred_at']);
            $table->index(['actor_id', 'occurred_at']);
            $table->index(['subject_type', 'subject_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('audit_events');
    }
};
