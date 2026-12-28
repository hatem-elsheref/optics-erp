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

            if ($role->exists) {
                $this->keepEveryonePlaced($role, $data->permissions);
            }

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
                // The slug lets a screen name a starter role still under its seeded name in its own language.
                data: $created
                    ? [...$after, 'role_slug' => $role->slug]
                    : ['role_slug' => $role->slug, 'before' => $before, 'after' => $after],
            ));

            return $role;
        }, attempts: 3);
    }

    /**
     * Without `branches.all` a person needs a branch of their own, as SaveUser asks of them.
     *
     * @param  list<string>  $permissions  what the role is to hold
     */
    private function keepEveryonePlaced(Role $role, array $permissions): void
    {
        $everywhere = static fn (array $held): bool => in_array('branches.all', Permissions::effective($held, [], []), true);

        if (! $everywhere($role->permissions) || $everywhere($permissions)) {
            return;
        }

        $users = $role->users()
            ->where('is_active', true)
            ->whereDoesntHave('branches')
            ->whereJsonDoesntContain('permissions_grant', 'branches.all')
            ->count();

        if ($users > 0) {
            ApiError::make('permissions', 'branches_required', ['users' => $users]);
        }
    }
}
