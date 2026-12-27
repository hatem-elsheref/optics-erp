<?php

declare(strict_types=1);

namespace App\Modules\Auth\Queries;

use App\Modules\Auth\Models\Role;
use App\Shared\Http\CursorPage;
use Illuminate\Contracts\Pagination\CursorPaginator;

/** Every role by name, with how many people have it. */
final class ListRoles
{
    /** @return CursorPaginator<int, Role> */
    public function handle(int $perPage = 25): CursorPaginator
    {
        return CursorPage::of(Role::query()->withCount('users')->orderBy('name')->orderBy('id'), $perPage);
    }
}
