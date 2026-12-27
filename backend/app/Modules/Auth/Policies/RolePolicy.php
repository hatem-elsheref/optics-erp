<?php

declare(strict_types=1);

namespace App\Modules\Auth\Policies;

use App\Modules\Auth\Models\User;

/** Roles are tenant-wide, so changing them takes `branches.all` too. */
final class RolePolicy
{
    /** Also the permission catalogue. Staff managers pick a role from the list. */
    public function viewAny(User $user): bool
    {
        return $user->hasPermission('roles.manage') || $user->hasPermission('users.manage');
    }

    public function view(User $user): bool
    {
        return $this->viewAny($user);
    }

    /** Also updating and deleting. */
    public function create(User $user): bool
    {
        return $user->hasPermission('roles.manage') && $user->seesAllBranches();
    }

    public function update(User $user): bool
    {
        return $this->create($user);
    }

    public function delete(User $user): bool
    {
        return $this->create($user);
    }
}
