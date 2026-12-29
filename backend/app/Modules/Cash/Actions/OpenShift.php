<?php

declare(strict_types=1);

namespace App\Modules\Cash\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Auth\Models\User;
use App\Modules\Cash\Data\OpenShiftData;
use App\Modules\Cash\Enums\ShiftStatus;
use App\Modules\Cash\Models\CashShift;
use App\Shared\Branches\RequireShop;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Documents\AllocateDocumentNumber;
use App\Shared\Documents\ClientRef;
use App\Shared\Documents\DocumentNumber;
use App\Shared\Http\ApiError;
use Brick\Math\BigDecimal;
use Carbon\CarbonImmutable;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

/**
 * Opens the current branch's shift (phase 3 spec §8, owner answer §16.1), held by the person opening it: a number
 * `SH-<BRANCH>-<Cairo year>-…`, the counted float as the opening balance (expected cash starts at it; no movement).
 * One open shift per branch (`shift_already_open`, field `shift`), checked under the branch's `shift` sequence lock
 * and backed by the unique `open_branch`; never in a warehouse (`branch_not_shop`).
 *
 * With a `client_ref` already recorded it opens nothing and answers with that shift (same branch and person).
 */
final class OpenShift
{
    public function __construct(
        private readonly AllocateDocumentNumber $numbers,
        private readonly CurrentBranch $branch,
        private readonly RequireShop $shop,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(OpenShiftData $data, User $actor): CashShift
    {
        $this->shop->check();

        return ClientRef::once(
            $data->clientRef,
            CashShift::class,
            fn (CashShift $earlier): bool => $earlier->branch_id === $this->branch->id() && $earlier->holder_id === $actor->id,
            fn (): CashShift => $this->openOnce($data, $actor),
        );
    }

    private function openOnce(OpenShiftData $data, User $actor): CashShift
    {
        try {
            return $this->open($data, $actor);
        } catch (UniqueConstraintViolationException $violation) {
            // Two opens at once meet at the unique open_branch (the sequence lock makes this rare); a ref's own
            // violation goes back to ClientRef.
            if (! str_contains($violation->getMessage(), 'open_branch')) {
                throw $violation;
            }

            ApiError::make('shift', 'shift_already_open');
        }
    }

    private function open(OpenShiftData $data, User $actor): CashShift
    {
        return DB::transaction(function () use ($data, $actor): CashShift {
            $now = CarbonImmutable::now('Africa/Cairo');
            // The sequence row is the first lock: two opens in one branch take turns here.
            $number = $this->numbers->handle('shift', $now);

            if (CashShift::query()->where('open_branch', $this->branch->id())->lockForUpdate()->value('id') !== null) {
                ApiError::make('shift', 'shift_already_open');
            }

            $float = (string) BigDecimal::of($data->openingFloat)->toScale(2);
            $shift = (new CashShift)->forceFill([
                'number' => DocumentNumber::shift($this->branch->get()->code, $now->year, $number),
                'status' => ShiftStatus::Open,
                'holder_id' => $actor->id,
                'opened_by' => $actor->id,
                'opened_at' => $now->utc(),
                'opening_float' => $float,
                'expected_cash' => $float,
                'client_ref' => $data->clientRef,
            ]);
            $shift->save();

            $this->audit->handle(new AuditEntry(
                event: 'cash_shift.opened',
                subject: $shift,
                subjectLabel: $shift->number,
                amountMinor: BigDecimal::of($float)->multipliedBy(100)->toInt(),
                data: ['number' => $shift->number, 'opening_float' => $float],
            ));

            return $shift;
        }, attempts: 3);
    }
}
