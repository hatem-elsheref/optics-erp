<?php

declare(strict_types=1);

namespace App\Modules\Auth\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Audit\Enums\Severity;
use App\Modules\Auth\Data\Permissions;
use App\Modules\Auth\Data\UserData;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Shared\Http\ApiError;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

/**
 * Creates a staff member, or replaces what their form holds. Nobody gives a role, permission or branch they do not
 * hold, or touches someone who reaches further than they do.
 */
final class SaveUser
{
    public function __construct(
        private readonly LockUser $lock,
        private readonly GuardDelegation $delegation,
        private readonly GuardUserLimit $limit,
        private readonly GuardLastOwner $lastOwner,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(UserData $data, User $actor, ?User $user = null): User
    {
        try {
            return $this->save($data, $actor, $user);
        } catch (UniqueConstraintViolationException $e) {
            $this->refuseTaken($e);
        }
    }

    private function save(UserData $data, User $actor, ?User $user): User
    {
        // Retried: two writes at once can deadlock on the locks below, and the second then sees the first.
        return DB::transaction(function () use ($data, $actor, $user): User {
            $user = $user === null ? new User : $this->lock->handle($user);
            $created = ! $user->exists;
            $before = [];

            if (! $created) {
                $this->delegation->reach($actor, $user, 'user');
                $before = $this->snapshot($user);
            }

            // Held until the end, so the role cannot be deleted or widened under this write.
            $role = Role::query()->lockForUpdate()->find($data->roleId);

            if ($role === null) {
                ApiError::make('role_id', 'exists');
            }

            $branchIds = array_values(Branch::query()->whereKey($data->branchIds)->orderBy('id')->pluck('id')->all());
            $this->guard($data, $actor, $role, $branchIds);

            if ($created) {
                $this->limit->handle();
                $user->password = (string) $data->password;
                // The creator knows it, so the person picks their own on the way in.
                $user->must_change_password = true;
            } elseif ($user->is_active && $user->isOwner() && ! $role->is_system) {
                $this->lastOwner->handle($user);
            }

            $user->fill([
                'name' => $data->name,
                'phone' => $data->phone,
                'username' => $data->username,
                'role_id' => $role->id,
                'permissions_grant' => $data->permissionsGrant,
                'permissions_deny' => $data->permissionsDeny,
            ])->save();
            $user->branches()->sync($branchIds);
            $user->setRelation('role', $role)->load('branches');

            $after = $this->snapshot($user);

            if ($before !== $after) {
                $this->audit->handle(new AuditEntry(
                    event: $created ? 'user.created' : 'user.updated',
                    severity: Severity::Notice,
                    subject: $user,
                    subjectLabel: $user->name,
                    data: $created ? $after : ['before' => $before, 'after' => $after],
                    branchIds: [...$before['branch_ids'] ?? [], ...$after['branch_ids']],
                ));
            }

            return $user;
        }, attempts: 3);
    }

    /**
     * Another write took the phone or username after the form checked it: the same answer the form gives.
     * The column is read from the index MySQL names, not from the statement, which carries what was typed.
     */
    private function refuseTaken(UniqueConstraintViolationException $e): never
    {
        $cause = (string) $e->getPrevious()?->getMessage();

        if (preg_match("/for key '(?:users\.)?users_(phone|username)_unique'/", $cause, $match) === 1) {
            ApiError::make($match[1], 'unique');
        }

        throw $e;
    }

    /** @param  list<string>  $branchIds */
    private function guard(UserData $data, User $actor, Role $role, array $branchIds): void
    {
        if ($role->is_system) {
            $overrides = ['permissions_grant' => $data->permissionsGrant, 'permissions_deny' => $data->permissionsDeny];

            foreach ($overrides as $field => $override) {
                if ($override !== []) {
                    ApiError::make($field, 'role_system');
                }
            }
        }

        // The role whole, whatever is denied from it, then what is added: together they cover the effective set.
        $this->delegation->role($actor, $role, 'role_id');
        $this->delegation->permissions($actor, $data->permissionsGrant, 'permissions_grant');
        $this->delegation->branches($actor, $branchIds, 'branch_ids');

        $effective = Permissions::effective($role->permissions, $data->permissionsGrant, $data->permissionsDeny);

        if ($branchIds === [] && ! in_array('branches.all', $effective, true)) {
            ApiError::make('branch_ids', 'branches_required');
        }
    }

    /**
     * What the audit trail keeps of a person. Never the password.
     *
     * @return array<string, mixed>
     */
    private function snapshot(User $user): array
    {
        $branchIds = $user->branches->modelKeys();
        sort($branchIds);

        return [
            'name' => $user->name,
            'phone' => $user->phone,
            'username' => $user->username,
            'role_id' => $user->role->id,
            'role' => $user->role->name,
            'role_slug' => $user->role->slug,
            'branch_ids' => $branchIds,
            'permissions_grant' => $user->permissions_grant,
            'permissions_deny' => $user->permissions_deny,
        ];
    }
}
