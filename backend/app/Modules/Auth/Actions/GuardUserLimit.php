<?php

declare(strict_types=1);

namespace App\Modules\Auth\Actions;

use App\Modules\Auth\Models\User;
use App\Shared\Http\ApiError;
use App\Shared\Tenancy\TenantProfile;

/**
 * Refuses one more active person than the tenant pays for. Call it inside the transaction that adds them: the rows
 * stay locked until it ends, so two requests cannot both take the last place.
 */
final class GuardUserLimit
{
    public function handle(): void
    {
        $max = TenantProfile::current()->maxUsers;
        $active = User::query()->lockForUpdate()->get(['id', 'is_active'])->where('is_active', true)->count();

        if ($active >= $max) {
            ApiError::make('user', 'limit_users', ['max' => $max]);
        }
    }
}
