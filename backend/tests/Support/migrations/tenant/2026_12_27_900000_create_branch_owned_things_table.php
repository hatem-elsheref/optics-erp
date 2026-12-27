<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Test-only: the stand-in for a branch-owned business table (see Tests\Support\Fixtures\BranchOwnedThing).
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('branch_owned_things', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->ulid('branch_id')->index();
            $table->string('name');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('branch_owned_things');
    }
};
