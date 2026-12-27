<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tenants', function (Blueprint $table): void {
            // The defaults let `tenant:create` insert a bare record; onboarding fills in the real values.
            $table->string('name')->default('')->after('id');
            $table->string('status')->default('trial')->after('name');
            $table->dateTime('trial_ends_at')->nullable()->after('status');
            $table->unsignedInteger('max_branches')->default(1)->after('trial_ends_at');
            $table->unsignedInteger('max_users')->default(5)->after('max_branches');
            $table->string('contact_phone')->nullable()->after('max_users');
            $table->text('notes')->nullable()->after('contact_phone');
        });
    }

    public function down(): void
    {
        Schema::table('tenants', function (Blueprint $table): void {
            $table->dropColumn(['name', 'status', 'trial_ends_at', 'max_branches', 'max_users', 'contact_phone', 'notes']);
        });
    }
};
