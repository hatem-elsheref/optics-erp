<?php

declare(strict_types=1);

namespace App\Modules\Auth\Actions;

use App\Modules\Auth\Data\Permissions;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Shared\Http\ApiError;

/**
 * Managing staff is not the same as being the owner: a person hands out only what they hold themselves, and does not
 * act on anyone who reaches further than they do. Every refusal is `beyond_own`. About what the actor sent, it names
 * what is out of reach; about another person, it says nothing of what they hold.
 * A person holds the branches they are assigned to, open or not; `branches.all` is every branch.
 */
final class GuardDelegation
{
    /** @param  list<string>  $permissions  what is being given or changed; `*` is everything */
    public function permissions(User $actor, array $permissions, string $field): void
    {
        $this->refuse($field, 'permissions', $this->missingPermissions($actor, $permissions));
    }

    /** @param  list<string>  $branchIds */
    public function branches(User $actor, array $branchIds, string $field): void
    {
        $this->refuse($field, 'branches', $this->missingBranches($actor, $branchIds));
    }

    /** Whether the actor may give someone this role. The owner role passes only from owner to owner. */
    public function role(User $actor, Role $role, string $field): void
    {
        if ($role->is_system && ! $actor->isOwner()) {
            ApiError::make($field, 'beyond_own');
        }

        $this->permissions($actor, $role->permissions, $field);
    }

    /** Whether the actor may act on this person at all. */
    public function reach(User $actor, User $target, string $field): void
    {
        if (! $this->reaches($actor, $target)) {
            ApiError::make($field, 'beyond_own');
        }
    }

    /**
     * The same question without the refusal, for lists. Without `branches.all` it leaves out anyone with no branch:
     * they are in none of the actor's.
     */
    public function reaches(User $actor, User $target): bool
    {
        $branchIds = $target->branches->modelKeys();

        return (! $target->isOwner() || $actor->isOwner())
            && $this->missingPermissions($actor, $target->permissions()) === []
            && $this->missingBranches($actor, $branchIds) === []
            && ($branchIds !== [] || $actor->seesAllBranches());
    }

    /**
     * @param  list<string>  $permissions
     * @return array<array-key, string>
     */
    private function missingPermissions(User $actor, array $permissions): array
    {
        $wanted = in_array(Permissions::ALL, $permissions, true) ? Permissions::all() : $permissions;

        return array_diff($wanted, $actor->permissions());
    }

    /**
     * @param  list<string>  $branchIds
     * @return array<array-key, string>
     */
    private function missingBranches(User $actor, array $branchIds): array
    {
        return $actor->seesAllBranches() ? [] : array_diff($branchIds, $actor->branches->modelKeys());
    }

    /** @param  array<array-key, string>  $offending */
    private function refuse(string $field, string $param, array $offending): void
    {
        if ($offending !== []) {
            ApiError::make($field, 'beyond_own', [$param => array_values(array_unique($offending))]);
        }
    }
}
