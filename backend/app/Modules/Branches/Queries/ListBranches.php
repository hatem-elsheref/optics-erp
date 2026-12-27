<?php

declare(strict_types=1);

namespace App\Modules\Branches\Queries;

use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Shared\Http\CursorPage;
use Illuminate\Contracts\Pagination\CursorPaginator;

/** The branches a person may see, by code: all of them with `branches.all`, else their own open ones. */
final class ListBranches
{
    /** @return CursorPaginator<int, Branch> */
    public function handle(User $user, int $perPage = 25): CursorPaginator
    {
        $branches = Branch::query();

        if (! $user->seesAllBranches()) {
            $branches->whereKey($user->allowedBranchIds());
        }

        return CursorPage::of($branches->orderBy('code')->orderBy('id'), $perPage);
    }
}
