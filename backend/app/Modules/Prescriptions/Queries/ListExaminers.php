<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Queries;

use App\Modules\Auth\Models\User;
use Illuminate\Support\Collection;

/**
 * Who may be named as the examiner of an exam in a branch (spec §15): active people allowed `prescriptions.examine`,
 * assigned to that branch or holding `branches.all`. By name. Permissions come from role, grants and denials, so they
 * are worked out per person; a shop's staff is small.
 */
final class ListExaminers
{
    /** @return Collection<int, User> */
    public function handle(string $branchId): Collection
    {
        return User::query()
            ->where('is_active', true)
            ->with('role')
            ->withExists(['branches as works_here' => fn ($query) => $query->where('branches.id', $branchId)])
            ->orderBy('name')
            ->orderBy('id')
            ->get()
            ->filter(fn (User $user): bool => $user->hasPermission('prescriptions.examine')
                && ($user->getAttribute('works_here') || $user->seesAllBranches()))
            ->values();
    }

    public function includes(string $branchId, string $userId): bool
    {
        return $this->handle($branchId)->contains('id', $userId);
    }
}
