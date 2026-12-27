<?php

declare(strict_types=1);

namespace App\Modules\Auth\Policies;

use App\Modules\Auth\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Staff are managed by whoever holds `users.manage`. How far that reaches over one person is checked by the write
 * itself (GuardDelegation), under lock.
 */
final class UserPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasPermission('users.manage');
    }

    /** Someone outside the viewer's branches is not there at all, as in the list. */
    public function view(User $user, User $target): Response
    {
        if (! $this->viewAny($user)) {
            return Response::deny();
        }

        $branchIds = $target->branches->modelKeys();
        $within = $user->seesAllBranches() || (! $target->seesAllBranches()
            && $branchIds !== [] && array_diff($branchIds, $user->branches->modelKeys()) === []);

        return $within ? Response::allow() : Response::denyAsNotFound();
    }

    public function create(User $user): bool
    {
        return $this->viewAny($user);
    }

    /** Also switching off and on, and resetting the password. */
    public function update(User $user): bool
    {
        return $this->viewAny($user);
    }
}
