<?php

declare(strict_types=1);

namespace App\Modules\Auth\Resources;

use App\Modules\Auth\Models\Role;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @property-read Role $resource */
final class RoleResource extends JsonResource
{
    /** @return array{id: string, slug: string, name: string, permissions: list<string>, is_system: bool, users_count: int} */
    public function toArray(Request $request): array
    {
        $role = $this->resource;

        return [
            'id' => $role->id,
            'slug' => $role->slug,
            'name' => $role->name,
            'permissions' => $role->permissions,
            'is_system' => $role->is_system,
            // The list counts them in its query; a single role is counted here.
            'users_count' => (int) ($role->users_count ?? $role->users()->count()),
        ];
    }
}
