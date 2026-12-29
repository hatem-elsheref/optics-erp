<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Queries;

use App\Shared\Tenancy\TenantProfile;

/** The shop's name and where its subscription stands. */
final class TenantBlock
{
    /** @return array{name: string, status: string, trial_ends_at: string|null} */
    public function handle(TenantProfile $tenant): array
    {
        return [
            'name' => $tenant->name,
            'status' => $tenant->status->value,
            'trial_ends_at' => $tenant->trialEndsAt?->toIso8601String(),
        ];
    }
}
