<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Queries;

use App\Modules\Auth\Models\User;
use App\Modules\Auth\Queries\ListUsers;
use App\Shared\Tenancy\TenantProfile;

/** Active people in the viewer's reach against the plan's limit. */
final class StaffBlock
{
    public function __construct(private readonly ListUsers $users) {}

    /** @return array{active: int, max: int} */
    public function handle(User $viewer, TenantProfile $tenant): array
    {
        return [
            'active' => $this->users->reachableBy($viewer)->where('is_active', true)->count(),
            'max' => $tenant->maxUsers,
        ];
    }
}
