<?php

declare(strict_types=1);

namespace App\Modules\Auth\Queries;

use App\Modules\Auth\Data\Permissions;
use App\Modules\Auth\Models\User;
use App\Shared\Http\CursorPage;
use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Database\Eloquent\Builder;

/**
 * Staff by name. Someone without `branches.all` sees only those who work in at least one of their branches and nowhere
 * else (the same rule as UserPolicy::view).
 */
final class ListUsers
{
    /** @return CursorPaginator<int, User> */
    public function handle(User $viewer, ?string $search = null, int $perPage = 25): CursorPaginator
    {
        $users = $this->reachableBy($viewer)->with(['role', 'branches']);

        if ($search !== null) {
            $this->search($users, $search);
        }

        return CursorPage::of($users->orderBy('name')->orderBy('id'), $perPage);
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

    /** @param  Builder<User>  $users */
    private function search(Builder $users, string $search): void
    {
        $term = addcslashes($search, '%_\\');
        // Phones are stored as +20…, so a number typed the local way (010…) is looked for as it is stored.
        $digits = str_replace([' ', '-'], '', $search);
        $phone = preg_match('/^0\d+\z/', $digits) === 1 ? '+2'.$digits : $term;

        $users->where(fn (Builder $query) => $query
            ->where('name', 'like', "%{$term}%")
            ->orWhere('username', 'like', "%{$term}%")
            ->orWhere('phone', 'like', "%{$phone}%"));
    }
}
