<?php

declare(strict_types=1);

namespace App\Modules\Auth\Resources;

use App\Modules\Auth\Models\PasswordResetRequest;
use App\Modules\Branches\Models\Branch;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @property-read PasswordResetRequest $resource */
final class PasswordRequestResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $passwordRequest = $this->resource;
        $user = $passwordRequest->user;

        return [
            'id' => $passwordRequest->id,
            'status' => $passwordRequest->status->value,
            'created_at' => $passwordRequest->created_at?->toIso8601String(),
            'requested_ip' => $passwordRequest->requested_ip,
            'user_agent' => $passwordRequest->user_agent,
            'user' => [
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
            ],
        ];
    }
}
