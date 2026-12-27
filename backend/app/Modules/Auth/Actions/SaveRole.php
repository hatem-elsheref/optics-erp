<?php

declare(strict_types=1);

namespace App\Modules\Auth\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Auth\Data\Permissions;
use App\Modules\Auth\Data\RoleData;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Shared\Http\ApiError;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Creates or replaces a role. The owner role is fixed. */
final class SaveRole
{
    public function __construct(
        private readonly GuardDelegation $guard,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(RoleData $data, User $actor, ?Role $role = null): Role
    {
        return DB::transaction(function () use ($data, $actor, $role): Role {
            // Read again under lock, so what is checked and recorded is what this write replaces.
            $role = $role === null
                ? new Role(['slug' => 'role-'.Str::lower((string) Str::ulid())])
                : Role::query()->lockForUpdate()->findOrFail($role->id);

            if ($role->is_system) {
                ApiError::make('role', 'role_system');
            }

            // Both what it holds now and what it is to hold: nobody strips a role of more than they have themselves.
            $this->guard->permissions($actor, Permissions::effective($role->permissions, [], []), 'permissions');
            $this->guard->permissions($actor, $data->permissions, 'permissions');

            $created = ! $role->exists;
            $before = $role->only(['name', 'permissions']);
            $role->fill(['name' => $data->name, 'permissions' => $data->permissions]);

            if (! $role->isDirty()) {
                return $role;
            }

            $role->save();
            $after = $role->only(['name', 'permissions']);

            $this->audit->handle(new AuditEntry(
                event: $created ? 'role.created' : 'role.updated',
                subject: $role,
                subjectLabel: $role->name,
                data: $created ? $after : ['before' => $before, 'after' => $after],
            ));

            return $role;
        }, attempts: 3);
    }
}
