<?php

declare(strict_types=1);

namespace App\Modules\Auth\Queries;

use App\Modules\Auth\Actions\GuardDelegation;
use App\Modules\Auth\Enums\PasswordRequestStatus;
use App\Modules\Auth\Models\PasswordResetRequest;
use App\Modules\Auth\Models\User;
use App\Shared\Http\PageList;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

/**
 * Pending "forgot password" requests, newest first, that the viewer could resolve: of active people they reach as in
 * the staff list (ListUsers::reachableBy) and may act on (GuardDelegation). Nobody sees their own.
 */
final class ListPasswordRequests
{
    public function __construct(
        private readonly ListUsers $users,
        private readonly GuardDelegation $delegation,
    ) {}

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
        $pending = PasswordResetRequest::query()->where('status', PasswordRequestStatus::Pending);

        // Permissions are worked out in PHP, so the eligible people come first and the page is taken from them.
        $eligible = $this->users->reachableBy($viewer)
            ->where('is_active', true)
            ->whereKeyNot($viewer->id)
            ->whereIn('users.id', (clone $pending)->select('user_id'))
            ->with(['role', 'branches'])
            ->get()
            ->filter(fn (User $person): bool => $this->delegation->reaches($viewer, $person));

        return $pending->whereIn('user_id', $eligible->modelKeys());
    }
}
