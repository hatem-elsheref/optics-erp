<?php

declare(strict_types=1);

namespace App\Modules\Cash\Support;

use App\Modules\Cash\Models\CashShift;
use App\Shared\Http\ApiError;
use Illuminate\Support\Facades\DB;
use LogicException;

/**
 * The "shift" step of the lock order (sequence → shift → customer or supplier → documents → products → levels): every
 * cash write takes the branch's open shift here first, after any document number, inside its transaction. The row
 * stays locked until that transaction ends, so a close waits for a payment in flight and counts it, and a payment that
 * waited for a close finds no open shift and is refused: cash never lands in a closed shift.
 */
final class OpenShiftLock
{
    /** @throws ApiError `shift_not_open` (field `shift`) when the branch has no open shift */
    public static function forBranch(string $branchId): CashShift
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('OpenShiftLock::forBranch must run inside a transaction.');
        }

        // By the unique open_branch (and the current branch, as every branch-scoped read): a locking read sees the
        // latest committed row, never a closed one.
        $shift = CashShift::query()->where('open_branch', $branchId)->lockForUpdate()->first()
            ?? ApiError::make('shift', 'shift_not_open');
        $shift->markLockedForCash();

        return $shift;
    }
}
