<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // "I forgot my password", waiting for someone who manages staff to set a new one or dismiss it.
        Schema::create('password_reset_requests', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            // No cascade: MySQL refuses one on a column a stored generated column reads. People are switched off, not deleted.
            $table->foreignUlid('user_id')->constrained();
            $table->string('status', 16);
            // Set only while pending, so the unique index allows one pending request per person and any number of closed ones.
            $table->char('pending_user_id', 26)->nullable()->storedAs("if(`status` = 'pending', `user_id`, null)");
            $table->string('requested_ip', 45)->nullable();
            $table->string('user_agent')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('resolved_at')->nullable();
            $table->foreignUlid('resolved_by')->nullable()->constrained('users')->nullOnDelete();

            $table->unique('pending_user_id');
            $table->index(['status', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('password_reset_requests');
    }
};
