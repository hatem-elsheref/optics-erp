<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Queries;

use App\Modules\Auth\Models\PasswordResetRequest;
use App\Modules\Auth\Models\User;
use App\Modules\Auth\Queries\ListPasswordRequests;
use Illuminate\Support\Collection;

/** The pending password requests the viewer could resolve. */
final class PasswordRequestsBlock
{
    private const SHOWN = 5;

    public function __construct(private readonly ListPasswordRequests $passwordRequests) {}

    /**
     * All of them, newest first, with whose and where they work: the branches and the attention count from these.
     *
     * @return Collection<int, PasswordResetRequest>
     */
    public function pending(User $viewer): Collection
    {
        return $this->passwordRequests->visibleTo($viewer)
            ->with('user.branches')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get()
            ->toBase();
    }

    /**
     * @param  Collection<int, PasswordResetRequest>  $pending
     * @return array{count: int, items: Collection<int, PasswordResetRequest>}
     */
    public function handle(Collection $pending): array
    {
        return ['count' => $pending->count(), 'items' => $pending->take(self::SHOWN)->values()];
    }
}
