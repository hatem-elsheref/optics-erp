<?php

declare(strict_types=1);

namespace App\Modules\Auth\Actions;

use App\Modules\Auth\Data\Permissions;
use App\Modules\Auth\Models\User;
use App\Shared\Http\ApiError;

/**
 * Managing staff is not the same as being the owner: a person hands out only what they hold themselves, and does not
 * act on anyone who reaches further than they do. Every refusal is `beyond_own`, naming what is out of reach.
 * A person holds the branches they are assigned to, open or not; `branches.all` is every branch.
 */
final class GuardDelegation
{
    /** @param  list<string>  $permissions  what is being given or changed; `*` is everything */
    public function permissions(User $actor, array $permissions, string $field): void
    {
        $wanted = in_array(Permissions::ALL, $permissions, true) ? Permissions::all() : $permissions;

        $this->refuse($field, 'permissions', array_diff($wanted, $actor->permissions()));
    }

    /** @param  list<string>  $branchIds */
    public function branches(User $actor, array $branchIds, string $field): void
    {
        if ($actor->seesAllBranches()) {
            return;
        }

        $this->refuse($field, 'branches', array_diff($branchIds, $actor->branches->modelKeys()));
    }

    /** Whether the actor may act on this person at all. */
    public function reach(User $actor, User $target, string $field): void
    {
        // Someone with every branch holds `branches.all`, so the first check already covers them.
        $this->permissions($actor, $target->permissions(), $field);
        $this->branches($actor, $target->branches->modelKeys(), $field);
    }

    /** @param  array<array-key, string>  $offending */
    private function refuse(string $field, string $param, array $offending): void
    {
        if ($offending !== []) {
            ApiError::make($field, 'beyond_own', [$param => array_values(array_unique($offending))]);
        }
    }
}
