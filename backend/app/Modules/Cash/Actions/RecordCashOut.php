<?php

declare(strict_types=1);

namespace App\Modules\Cash\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Auth\Models\User;
use App\Modules\Cash\Data\CashOutData;
use App\Modules\Cash\Models\CashMovement;
use App\Modules\Cash\Support\OpenShiftLock;
use App\Shared\Branches\RequireShop;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Documents\ClientRef;
use App\Shared\Http\ApiError;
use Brick\Math\BigDecimal;
use Illuminate\Support\Facades\DB;

/**
 * Takes cash out of the current branch's open shift by hand (phase 3 spec §8, owner answer §16.1): an expense, or a
 * hand-over to the owner or the safe, with a reason. Only the holder does it (403 `shift_not_holder`); no open shift
 * `shift_not_open`; never below an empty drawer (`drawer_insufficient`).
 *
 * With a `client_ref` already recorded it takes nothing out and answers with that movement (same branch and person).
 */
final class RecordCashOut
{
    public function __construct(
        private readonly CurrentBranch $branch,
        private readonly RequireShop $shop,
        private readonly PostCashMovement $post,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(CashOutData $data, User $actor): CashMovement
    {
        $this->shop->check();

        return ClientRef::once(
            $data->clientRef,
            CashMovement::class,
            fn (CashMovement $earlier): bool => $earlier->branch_id === $this->branch->id() && $earlier->user_id === $actor->id,
            fn (): CashMovement => $this->record($data, $actor),
        );
    }

    private function record(CashOutData $data, User $actor): CashMovement
    {
        return DB::transaction(function () use ($data, $actor): CashMovement {
            $shift = OpenShiftLock::forBranch($this->branch->id());

            if ($shift->holder_id !== $actor->id) {
                ApiError::make('shift', 'shift_not_holder', status: 403);
            }

            $amount = '-'.BigDecimal::of($data->amount)->toScale(2);
            $movement = $this->post->handle($shift, $data->type, $amount, null, null, $data->reason, $data->clientRef);

            $this->audit->handle(new AuditEntry(
                event: 'cash_movement.created',
                subject: $movement,
                subjectLabel: $shift->number,
                amountMinor: BigDecimal::of($movement->amount)->multipliedBy(100)->toInt(),
                data: ['shift_number' => $shift->number, 'type' => $data->type->value, 'amount' => $movement->amount],
                reason: $data->reason,
            ));

            return $movement;
        }, attempts: 3);
    }
}
