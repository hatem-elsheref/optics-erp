<?php

declare(strict_types=1);

namespace App\Modules\Cash\Queries;

use App\Modules\Auth\Models\User;
use App\Modules\Cash\Models\CashShift;

/**
 * A shift's report: the shift and its movements in the order they happened. Out of the viewer's reach (another
 * branch, or a shift they did not hold without `cash.view_all`) it is not found.
 */
final class ShowShift
{
    public function handle(string $id, User $viewer): CashShift
    {
        return ShiftReach::of(CashShift::query(), $viewer)
            ->with([...ShiftReach::PEOPLE, 'movements' => fn ($q) => $q->orderBy('created_at')->orderBy('id'), 'movements.user:id,name'])
            ->findOrFail($id);
    }
}
