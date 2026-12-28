<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // One row per eye and kind (glasses or contact lenses); never changed after insert.
        Schema::create('prescription_lines', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('prescription_id')->constrained();
            $table->string('eye', 2);
            $table->string('kind', 16);
            $table->decimal('sph', 5, 2);
            $table->decimal('cyl', 5, 2)->nullable();
            $table->unsignedSmallInteger('axis')->nullable();
            // Glasses.
            $table->decimal('add', 4, 2)->nullable();
            $table->decimal('prism', 4, 2)->nullable();
            $table->string('prism_base', 8)->nullable();
            $table->string('va', 10)->nullable();
            $table->decimal('pd', 4, 1)->nullable();
            $table->decimal('height', 4, 1)->nullable();
            // Contact lenses.
            $table->decimal('bc', 4, 2)->nullable();
            $table->decimal('dia', 4, 2)->nullable();
            $table->string('brand', 80)->nullable();

            $table->unique(['prescription_id', 'eye', 'kind']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('prescription_lines');
    }
};
