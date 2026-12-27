<?php

declare(strict_types=1);

namespace App\Modules\Auth\Queries;

use App\Modules\Auth\Models\Role;
use App\Shared\Database\Like;
use App\Shared\Http\PageList;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

/** The roles by name, with how many people have each. */
final class ListRoles
{
    /** @return LengthAwarePaginator<int, Role> */
    public function handle(?string $search = null, int $perPage = PageList::DEFAULT_SIZE): LengthAwarePaginator
    {
        $roles = Role::query()->withCount('users');

        if ($search !== null) {
            $roles->where('name', 'like', Like::contains($search));
        }

        return $roles->orderBy('name')->orderBy('id')->paginate($perPage);
    }
}
