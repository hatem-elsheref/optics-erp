<?php

declare(strict_types=1);

namespace App\Modules\Auth\Resources;

use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @property-read User $resource */
final class UserResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $user = $this->resource;

        return [
            'id' => $user->id,
            'name' => $user->name,
            'phone' => $user->phone,
            'username' => $user->username,
            'role' => ['id' => $user->role->id, 'slug' => $user->role->slug, 'name' => $user->role->name],
            'branches' => $user->branches
                ->sortBy('code')
                ->values()
                ->map(fn (Branch $branch): array => ['id' => $branch->id, 'code' => $branch->code, 'name' => $branch->name])
                ->all(),
            'permissions_grant' => $user->permissions_grant,
            'permissions_deny' => $user->permissions_deny,
            'is_active' => $user->is_active,
            'must_change_password' => $user->must_change_password,
            'pending_password_request' => $user->pendingPasswordRequest === null
                ? null
                : ['created_at' => $user->pendingPasswordRequest->created_at?->toIso8601String()],
            'last_login_at' => $user->last_login_at?->toIso8601String(),
            'created_at' => $user->created_at?->toIso8601String(),
        ];
    }
}
