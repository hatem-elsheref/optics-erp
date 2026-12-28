<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Never changed after insert: a correction is a new row naming the one it corrects.
        Schema::create('prescriptions', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->string('number', 40)->unique();
            $table->foreignUlid('customer_id')->constrained();
            // Where it was recorded, for reports; prescriptions are seen in every branch.
            $table->foreignUlid('branch_id')->constrained();
            $table->foreignUlid('recorded_by')->constrained('users');
            $table->string('source', 16);
            $table->foreignUlid('examiner_id')->nullable()->constrained('users');
            $table->string('doctor_name', 120)->nullable();
            $table->string('clinic_name', 120)->nullable();
            $table->date('issued_on')->nullable();
            $table->date('examined_on');
            $table->json('purpose');
            $table->unsignedTinyInteger('recall_months')->default(12);
            $table->decimal('pd_binocular', 4, 1)->nullable();
            $table->text('notes')->nullable();
            // Corrected at most once; a correction may itself be corrected.
            $table->ulid('corrects_id')->nullable()->unique();
            $table->timestamps();

            $table->foreign('corrects_id')->references('id')->on('prescriptions');
            // The latest per customer, and the list's last exam.
            $table->index(['customer_id', 'examined_on']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('prescriptions');
    }
};
