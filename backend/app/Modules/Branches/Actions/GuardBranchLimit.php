<?php

declare(strict_types=1);

namespace App\Modules\Branches\Actions;

use App\Modules\Branches\Models\Branch;
use App\Shared\Http\ApiError;
use App\Shared\Tenancy\TenantProfile;

/**
 * Refuses one more open branch than the tenant pays for. Call it inside the transaction that opens the branch: the
 * rows stay locked until it ends, so two requests cannot both take the last place.
 */
final class GuardBranchLimit
{
    public function handle(): void
    {
        $max = TenantProfile::current()->maxBranches;
        $active = Branch::query()->lockForUpdate()->get(['id', 'is_active'])->where('is_active', true)->count();

        if ($active >= $max) {
            ApiError::make('branch', 'limit_branches', ['max' => $max]);
        }
    }
}
