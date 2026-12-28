<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Prescription photos and customer documents. The file lives on the tenant's private disk at `path`.
        Schema::create('prescription_attachments', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('customer_id')->constrained();
            // Null: a customer document, or an upload from the prescription form not linked yet (`pending`).
            $table->foreignUlid('prescription_id')->nullable()->constrained();
            $table->string('path');
            $table->string('original_name');
            $table->string('mime', 100);
            $table->unsignedInteger('size');
            // Sent from the prescription form before saving it: swept after 24 h if never linked.
            $table->boolean('pending')->default(false);
            $table->foreignUlid('uploaded_by')->constrained('users');
            // Soft removal; the file is swept 30 days later.
            $table->timestamp('removed_at')->nullable();
            $table->timestamps();

            $table->index(['customer_id', 'created_at']);
            $table->index(['pending', 'created_at']);
            $table->index('removed_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('prescription_attachments');
    }
};
