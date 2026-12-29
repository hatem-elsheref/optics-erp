<?php

declare(strict_types=1);

namespace App\Modules\Cash\Actions;

use App\Modules\Cash\Enums\CashMovementType;
use App\Modules\Cash\Models\CashMovement;
use App\Modules\Cash\Models\CashShift;
use App\Shared\Http\ApiError;
use Brick\Math\BigDecimal;
use Brick\Math\Exception\RoundingNecessaryException;
use Illuminate\Support\Facades\Auth;
use LogicException;

/**
 * The only writer of `cash_movements` and of `cash_shifts.expected_cash` (opening float + the sum of the shift's
 * movements). Call it inside the document's transaction with the shift from OpenShiftLock::forBranch() in that same
 * transaction. No movement may take the expected cash below zero (`drawer_insufficient`, field `amount`,
 * `params.available` = the cash expected in the drawer).
 */
final class PostCashMovement
{
    /**
     * @param  string  $amount  signed (+ into the drawer), at most 2 places, never zero, with the sign of its type
     * @param  string|null  $sourceType  the document that moved the cash (a morph key); null for an expense or hand-over
     * @param  string|null  $clientRef  the cash-out form's ULID (`ClientRef`); documents keep their own
     */
    public function handle(
        CashShift $locked,
        CashMovementType $type,
        string $amount,
        ?string $sourceType,
        ?string $sourceId,
        ?string $reason,
        ?string $clientRef = null,
    ): CashMovement {
        if ($locked->getConnection()->transactionLevel() === 0) {
            throw new LogicException('PostCashMovement must run inside a transaction.');
        }

        if (! $locked->isLockedForCash()) {
            throw new LogicException('PostCashMovement needs the shift locked by OpenShiftLock in this transaction.');
        }

        if (! $locked->isOpen()) {
            ApiError::make('shift', 'shift_closed');
        }

        $value = $this->amount($type, $amount);
        // The mark proves this transaction holds the lock, not that the instance is current: read the row (already ours).
        $current = BigDecimal::of((string) CashShift::query()->whereKey($locked->id)->lockForUpdate()->value('expected_cash'));
        $expected = $current->plus($value);

        if ($expected->isNegative()) {
            ApiError::make('amount', 'drawer_insufficient', ['available' => (string) $current->toScale(2)]);
        }

        $movement = (new CashMovement)->forceFill([
            'shift_id' => $locked->id,
            'branch_id' => $locked->branch_id,
            'type' => $type,
            'amount' => (string) $value,
            'reason' => $reason,
            'source_type' => $sourceType,
            'source_id' => $sourceId,
            'user_id' => Auth::id(),
            'client_ref' => $clientRef,
        ]);
        $movement->save();

        // A query update: the shift's model guard allows it, but a save would also write whatever else is dirty.
        CashShift::query()->whereKey($locked->id)->update(['expected_cash' => (string) $expected->toScale(2)]);
        $locked->forceFill(['expected_cash' => (string) $expected->toScale(2)])->syncOriginalAttribute('expected_cash');

        return $movement;
    }

    private function amount(CashMovementType $type, string $amount): BigDecimal
    {
        try {
            $value = BigDecimal::of($amount)->toScale(2);
        } catch (RoundingNecessaryException) {
            throw new LogicException("A cash movement has at most 2 places: {$amount}.");
        }

        if ($value->getSign() !== $type->sign()) {
            throw new LogicException("A {$type->value} movement cannot be {$amount}.");
        }

        return $value;
    }
}
