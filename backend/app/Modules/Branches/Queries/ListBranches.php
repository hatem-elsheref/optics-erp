<?php

declare(strict_types=1);

namespace App\Modules\Branches\Queries;

use App\Modules\Auth\Models\User;
use App\Modules\Branches\Data\BranchFilters;
use App\Modules\Branches\Models\Branch;
use App\Shared\Database\Like;
use App\Shared\Database\Sort;
use App\Shared\Http\PageList;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

/** The branches a person may see, by code unless asked otherwise: all with `branches.all`, else their own open ones. */
final class ListBranches
{
    /** @return LengthAwarePaginator<int, Branch> */
    public function handle(User $user, BranchFilters $filters, int $perPage = PageList::DEFAULT_SIZE): LengthAwarePaginator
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

        return $branches->orderBy($sort->column, $sort->direction)->orderBy('id', $sort->direction)->paginate($perPage);
    }
}
