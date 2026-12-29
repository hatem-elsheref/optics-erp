<?php

declare(strict_types=1);

namespace App\Modules\Auth\Resources;

use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Shared\Tenancy\TenantProfile;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The signed-in person and everything the SPA needs to draw itself.
 *
 * @property-read User $resource
 */
final class MeResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $user = $this->resource;
        $tenant = TenantProfile::current();

        return [
            'id' => $user->id,
            'name' => $user->name,
            'phone' => $user->phone,
            'username' => $user->username,
            'locale' => $user->locale,
            // While true, every other request is refused with password_change_required until PUT /api/auth/password.
            'must_change_password' => $user->must_change_password,
            'role' => ['id' => $user->role->id, 'slug' => $user->role->slug, 'name' => $user->role->name],
            'permissions' => $user->permissions(),
            'branches' => Branch::query()
                ->whereKey($user->allowedBranchIds())
                ->orderBy('code')
                ->get()
                ->map(fn (Branch $branch): array => [
                    'id' => $branch->id, 'code' => $branch->code, 'name' => $branch->name, 'kind' => $branch->kind->value,
                ])
                ->all(),
            'tenant' => [
                'name' => $tenant->name,
                'status' => $tenant->status->value,
                'trial_ends_at' => $tenant->trialEndsAt?->toIso8601String(),
                'max_branches' => $tenant->maxBranches,
                'max_users' => $tenant->maxUsers,
            ],
        ];
    }
}
