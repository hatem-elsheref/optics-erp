<?php

declare(strict_types=1);

namespace App\Modules\Branches\Queries;

use App\Modules\Auth\Models\User;
use App\Modules\Branches\Data\BranchFilters;
use App\Modules\Branches\Models\Branch;
use App\Shared\Database\Like;
use App\Shared\Database\Sort;
use App\Shared\Http\CursorPage;
use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Database\Eloquent\Builder;

/** The branches a person may see, by code unless asked otherwise: all with `branches.all`, else their own open ones. */
final class ListBranches
{
    /** @return CursorPaginator<int, Branch> */
    public function handle(User $user, BranchFilters $filters, int $perPage = 25): CursorPaginator
    {
        $branches = Branch::query();

        if (! $user->seesAllBranches()) {
            $branches->whereKey($user->allowedBranchIds());
        }

        if ($filters->search !== null) {
            $term = Like::contains($filters->search);
            $branches->where(fn (Builder $query) => $query->where('name', 'like', $term)->orWhere('code', 'like', $term));
        }

        if ($filters->isActive !== null) {
            $branches->where('is_active', $filters->isActive);
        }

        $sort = Sort::parse($filters->sort);

        // Cast, so that a mangled cursor is refused before the database sees it.
        if ($sort->column === 'created_at') {
            $branches->withCasts(['created_at' => 'immutable_datetime']);
        }

        return CursorPage::of($branches->orderBy($sort->column, $sort->direction)->orderBy('id', $sort->direction), $perPage);
    }
}
