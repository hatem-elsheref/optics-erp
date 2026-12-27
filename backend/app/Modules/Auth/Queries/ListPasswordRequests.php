<?php

declare(strict_types=1);

namespace App\Modules\Auth\Queries;

use App\Modules\Auth\Enums\PasswordRequestStatus;
use App\Modules\Auth\Models\PasswordResetRequest;
use App\Modules\Auth\Models\User;
use App\Shared\Http\PageList;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

/**
 * Pending "forgot password" requests, newest first, of active people the viewer reaches as in the staff list
 * (ListUsers::reachableBy). Only an owner sees an owner's; nobody sees their own (they cannot reset themselves).
 */
final class ListPasswordRequests
{
    public function __construct(private readonly ListUsers $users) {}

    /** @return LengthAwarePaginator<int, PasswordResetRequest> */
    public function handle(User $viewer, int $perPage = PageList::DEFAULT_SIZE): LengthAwarePaginator
    {
        return $this->visibleTo($viewer)
            ->with(['user.role', 'user.branches'])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage);
    }

    /**
     * For the list and the dashboard's count.
     *
     * @return Builder<PasswordResetRequest>
     */
    public function visibleTo(User $viewer): Builder
    {
        $people = $this->users->reachableBy($viewer)->where('is_active', true)->whereKeyNot($viewer->id);

        if (! $viewer->isOwner()) {
            $people->whereDoesntHave('role', fn (Builder $role) => $role->where('is_system', true));
        }

        return PasswordResetRequest::query()
            ->where('status', PasswordRequestStatus::Pending)
            ->whereIn('user_id', $people->select('users.id'));
    }
}
