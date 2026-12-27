<?php

declare(strict_types=1);

namespace App\Modules\Auth\Queries;

use App\Modules\Auth\Models\Role;
use App\Shared\Database\Like;
use App\Shared\Http\CursorPage;
use Illuminate\Contracts\Pagination\CursorPaginator;

/** The roles by name, with how many people have each. */
final class ListRoles
{
    /** @return CursorPaginator<int, Role> */
    public function handle(?string $search = null, int $perPage = 25): CursorPaginator
    {
        $roles = Role::query()->withCount('users');

        if ($search !== null) {
            $roles->where('name', 'like', Like::contains($search));
        }

        return CursorPage::of($roles->orderBy('name')->orderBy('id'), $perPage);
    }
}
