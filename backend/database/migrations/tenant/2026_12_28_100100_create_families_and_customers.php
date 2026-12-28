<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Two tables that name each other: the holder's key is added once customers exists.
        Schema::create('families', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            // Null only while the family is being made.
            $table->ulid('holder_customer_id')->nullable();
            $table->string('name')->nullable();
            $table->timestamps();
        });

        // Customers are archived, never deleted.
        Schema::create('customers', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->string('code', 20)->unique();
            $table->foreignUlid('family_id')->nullable()->constrained();
            $table->string('relationship', 16)->nullable();
            $table->string('name', 120);
            $table->string('name_search')->index();
            // Not unique: a family, or old duplicates, may share a phone.
            $table->string('mobile', 21)->nullable()->index();
            $table->boolean('mobile_verified')->default(false);
            $table->string('mobile_search', 20)->nullable()->index();
            $table->string('mobile_alt', 21)->nullable();
            $table->string('gender', 8)->nullable();
            $table->date('birth_date')->nullable();
            $table->boolean('birth_date_estimated')->default(false);
            $table->text('notes')->nullable();
            $table->date('next_exam_due_on')->nullable();
            $table->boolean('whatsapp_opt_in')->default(false);
            $table->timestamp('whatsapp_opt_in_at')->nullable();
            $table->foreignUlid('created_branch_id')->constrained('branches');
            $table->foreignUlid('created_by')->constrained('users');
            $table->timestamp('archived_at')->nullable()->index();
            $table->timestamps();
        });

        Schema::table('families', function (Blueprint $table): void {
            $table->foreign('holder_customer_id')->references('id')->on('customers');
        });
    }

    public function down(): void
    {
        Schema::table('families', function (Blueprint $table): void {
            $table->dropForeign(['holder_customer_id']);
        });
        Schema::dropIfExists('customers');
        Schema::dropIfExists('families');
    }
};
