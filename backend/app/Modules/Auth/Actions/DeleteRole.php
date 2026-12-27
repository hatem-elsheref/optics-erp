<?php

declare(strict_types=1);

namespace App\Modules\Auth\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Auth\Models\Role;
use App\Shared\Http\ApiError;
use Illuminate\Support\Facades\DB;

/** Removes a role nobody has. The owner role stays. */
final class DeleteRole
{
    public function __construct(private readonly RecordAudit $audit) {}

    public function handle(Role $role): void
    {
        DB::transaction(function () use ($role): void {
            // The lock also holds back anyone being given this role until it is gone.
            $role = Role::query()->lockForUpdate()->findOrFail($role->id);

            if ($role->is_system) {
                ApiError::make('role', 'role_system');
            }

            $users = $role->users()->count();

            if ($users > 0) {
                ApiError::make('role', 'role_in_use', ['users' => $users]);
            }

            $role->delete();

            $this->audit->handle(new AuditEntry(
                event: 'role.deleted',
                subject: $role,
                subjectLabel: $role->name,
                data: $role->only(['name', 'permissions']),
            ));
        }, attempts: 3);
    }
}
