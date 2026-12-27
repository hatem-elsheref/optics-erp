<?php

declare(strict_types=1);

namespace App\Modules\Auth\Queries;

use App\Modules\Auth\Data\Permissions;
use App\Modules\Auth\Data\UserFilters;
use App\Modules\Auth\Models\User;
use App\Shared\Database\Like;
use App\Shared\Database\Sort;
use App\Shared\Http\PageList;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

/**
 * Staff, by name unless asked otherwise. Someone without `branches.all` sees only those who work in at least one of their
 * branches and nowhere else (the same rule as UserPolicy::view).
 */
final class ListUsers
{
    /** @return LengthAwarePaginator<int, User> */
    public function handle(User $viewer, UserFilters $filters, int $perPage = PageList::DEFAULT_SIZE): LengthAwarePaginator
    {
        return $this->matching($viewer, $filters)->paginate($perPage);
    }

    /**
     * The people the viewer reaches, narrowed and ordered as asked. For the list and its export.
     *
     * @return Builder<User>
     */
    public function matching(User $viewer, UserFilters $filters): Builder
    {
        $users = $this->reachableBy($viewer)->with(['role', 'branches', 'pendingPasswordRequest']);

        if ($filters->search !== null) {
            $this->search($users, $filters->search);
        }

        if ($filters->roleId !== null) {
            $users->where('role_id', $filters->roleId);
        }

        if ($filters->branchId !== null) {
            $users->whereHas('branches', fn (Builder $query) => $query->whereKey($filters->branchId));
        }

        if ($filters->isActive !== null) {
            $users->where('is_active', $filters->isActive);
        }

        return $this->sorted($users, Sort::parse($filters->sort));
    }

    /**
     * The people the viewer reaches, for anything that lists or counts staff.
     *
     * @return Builder<User>
     */
    public function reachableBy(User $viewer): Builder
    {
        $users = User::query();

        if (! $viewer->seesAllBranches()) {
            $this->within($users, $viewer->branches->modelKeys());
        }

        return $users;
    }

    /**
     * Those not holding `branches.all`: it is denied to them, or neither their grants nor their role give it.
     *
     * @param  Builder<User>  $users
     */
    public function withoutAllBranches(Builder $users): void
    {
        $users->where(fn (Builder $query) => $query
            ->whereJsonContains('permissions_deny', 'branches.all')
            ->orWhere(fn (Builder $query) => $query
                ->whereJsonDoesntContain('permissions_grant', 'branches.all')
                ->whereDoesntHave('role', fn (Builder $role) => $role
                    ->whereJsonContains('permissions', Permissions::ALL)
                    ->orWhereJsonContains('permissions', 'branches.all'))));
    }

    /**
     * @param  Builder<User>  $users
     * @param  list<string>  $branchIds
     */
    private function within(Builder $users, array $branchIds): void
    {
        $users->whereHas('branches')->whereDoesntHave('branches', fn (Builder $query) => $query->whereKeyNot($branchIds));

        $this->withoutAllBranches($users);
    }

    /**
     * Ties are broken by id, so pages never skip or repeat anyone. MySQL orders NULL first, so never having signed in
     * sorts as the oldest sign-in.
     *
     * @param  Builder<User>  $users
     * @return Builder<User>
     */
    private function sorted(Builder $users, Sort $sort): Builder
    {
        return $users->orderBy($sort->column, $sort->direction)->orderBy('id', $sort->direction);
    }

    /** @param  Builder<User>  $users */
    private function search(Builder $users, string $search): void
    {
        $term = Like::contains($search);
        // Phones are stored as +20…, so a number typed the local way (010…) is looked for as it is stored.
        $digits = str_replace([' ', '-'], '', $search);
        $phone = match (true) {
            preg_match('/^0\d+\z/', $digits) === 1 => Like::contains('+2'.$digits),
            preg_match('/^\+?\d+\z/', $digits) === 1 => Like::contains($digits),
            default => $term,
        };

        $users->where(fn (Builder $query) => $query
            ->where('name', 'like', $term)
            ->orWhere('username', 'like', $term)
            ->orWhere('phone', 'like', $phone));
    }
}
