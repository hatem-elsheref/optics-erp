<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Modules\Auth\Data\Permissions;
use App\Modules\Auth\Models\Role;
use Illuminate\Database\Seeder;

/** What every new tenant starts with. Safe to run again: existing roles are left as they are. */
final class TenantSeeder extends Seeder
{
    public function run(): void
    {
        foreach (Permissions::starterRoles() as $role) {
            Role::query()->firstOrCreate(
                ['slug' => $role['slug']],
                ['name' => $role['name'], 'permissions' => $role['permissions'], 'is_system' => $role['system']],
            );
        }
    }
}
