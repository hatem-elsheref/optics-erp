<?php

declare(strict_types=1);

namespace App\Modules\Cash\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Audit\Enums\Severity;
use App\Modules\Auth\Models\User;
use App\Modules\Cash\Data\CloseShiftData;
use App\Modules\Cash\Enums\ShiftStatus;
use App\Modules\Cash\Models\CashShift;
use App\Shared\Http\ApiError;
use Brick\Math\BigDecimal;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Closes a shift of the current branch by its count (phase 3 spec §8): `expected_cash` as kept by its movements,
 * `counted_cash` as found, `difference` = counted − expected (negative a shortage). The holder closes it; someone else
 * only with `cash.view_all` (a forced close, `forced` in the audit), else 403 `shift_not_holder`. A closed shift is
 * refused `shift_closed`.
 *
 * Locks the shift row first (the "shift" step of the lock order): a cash payment in flight finishes first and is
 * counted; one that waited for this close finds no open shift.
 */
final class CloseShift
{
    public function __construct(private readonly RecordAudit $audit) {}

    public function handle(string $shiftId, CloseShiftData $data, User $actor): CashShift
    {
        return DB::transaction(function () use ($shiftId, $data, $actor): CashShift {
            $shift = CashShift::query()->lockForUpdate()->findOrFail($shiftId);

            if (! $shift->isOpen()) {
                ApiError::make('shift', 'shift_closed');
            }

            $forced = $shift->holder_id !== $actor->id;

            if ($forced && ! $actor->hasPermission('cash.view_all')) {
                ApiError::make('shift', 'shift_not_holder', status: 403);
            }

            $counted = BigDecimal::of($data->countedCash)->toScale(2);
            $difference = $counted->minus($shift->expected_cash);

            $shift->forceFill([
                'status' => ShiftStatus::Closed,
                'closed_by' => $actor->id,
                'closed_at' => CarbonImmutable::now('UTC'),
                'counted_cash' => (string) $counted,
                'difference' => (string) $difference,
                'close_note' => $data->closeNote,
            ])->save();

            $this->audit->handle(new AuditEntry(
                event: 'cash_shift.closed',
                severity: $difference->isZero() && ! $forced ? Severity::Info : Severity::Notice,
                subject: $shift,
                subjectLabel: $shift->number,
                amountMinor: $difference->multipliedBy(100)->toInt(),
                data: [
                    'number' => $shift->number, 'expected_cash' => $shift->expected_cash, 'counted_cash' => (string) $counted,
                    'difference' => (string) $difference, 'forced' => $forced,
                ],
                reason: $data->closeNote,
            ));

            return $shift;
        }, attempts: 3);
    }
}
