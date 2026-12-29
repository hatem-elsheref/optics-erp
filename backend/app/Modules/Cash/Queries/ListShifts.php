<?php

declare(strict_types=1);

namespace App\Modules\Cash\Queries;

use App\Modules\Auth\Models\User;
use App\Modules\Cash\Enums\ShiftStatus;
use App\Modules\Cash\Models\CashShift;
use App\Shared\Http\PageList;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

/** The current branch's shifts, newest opened first: every one with `cash.view_all`, else those the viewer held. */
final class ListShifts
{
    /** @return LengthAwarePaginator<int, CashShift> */
    public function handle(User $viewer, ?ShiftStatus $status, int $perPage = PageList::DEFAULT_SIZE): LengthAwarePaginator
    {
        return ShiftReach::of(CashShift::query(), $viewer)
            ->with(ShiftReach::PEOPLE)
            ->when($status, fn (Builder $q, ShiftStatus $status) => $q->where('status', $status->value))
            ->orderByDesc('opened_at')
            ->orderByDesc('id')
            ->paginate($perPage);
    }
}
