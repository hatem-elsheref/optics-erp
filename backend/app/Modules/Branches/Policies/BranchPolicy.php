<?php

declare(strict_types=1);

namespace App\Modules\Branches\Policies;

use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;

/** Branch-bounded administration: without `branches.all`, nobody acts outside their own branches. */
final class BranchPolicy
{
    /** Everyone signed in may list; ListBranches narrows what they get. */
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Branch $branch): bool
    {
        return $this->reaches($user, $branch);
    }

    public function create(User $user): bool
    {
        return $user->hasPermission('branches.manage') && $user->seesAllBranches();
    }

    /** Also activating and deactivating. */
    public function update(User $user, Branch $branch): bool
    {
        return $user->hasPermission('branches.manage') && $this->reaches($user, $branch);
    }

    /** canReachBranch() knows active branches only, so a closed one is reopened with `branches.all`. */
    private function reaches(User $user, Branch $branch): bool
    {
        return $user->seesAllBranches() || $user->canReachBranch($branch->id);
    }
}
