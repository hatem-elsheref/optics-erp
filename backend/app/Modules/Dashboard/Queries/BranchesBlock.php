<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Queries;

use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Shared\Tenancy\TenantProfile;

/** Branches the viewer reaches against the plan's limit. */
final class BranchesBlock
{
    /** @return array{active: int, max: int} */
    public function handle(User $viewer, TenantProfile $tenant): array
    {
        return [
            'active' => $viewer->seesAllBranches()
                ? Branch::query()->where('is_active', true)->count()
                : count($viewer->allowedBranchIds()),
            'max' => $tenant->maxBranches,
        ];
    }
}
