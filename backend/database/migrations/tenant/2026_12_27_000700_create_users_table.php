<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Query\Expression;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->string('name');
            $table->string('phone', 20)->nullable()->unique();
            $table->string('username', 64)->nullable()->unique();
            $table->string('password');
            $table->foreignUlid('role_id')->constrained();
            // MySQL takes a default for a JSON column only as an expression.
            $table->json('permissions_grant')->default(new Expression('(JSON_ARRAY())'));
            $table->json('permissions_deny')->default(new Expression('(JSON_ARRAY())'));
            $table->boolean('is_active')->default(true);
            $table->string('locale', 2)->default('ar');
            $table->timestamp('last_login_at')->nullable();
            $table->rememberToken();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('users');
    }
};
