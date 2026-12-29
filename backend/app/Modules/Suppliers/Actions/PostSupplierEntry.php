<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Actions;

use App\Modules\Suppliers\Enums\LedgerType;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Models\SupplierLedgerEntry;
use Brick\Math\BigDecimal;
use Brick\Math\Exception\RoundingNecessaryException;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Auth;
use LogicException;

/**
 * The only writer of `supplier_ledger` and `suppliers.balance`. Call it inside the transaction that saves the document,
 * with the supplier from Supplier::lockForPosting() in that same transaction: the row stays locked until it ends, so two
 * documents of one supplier are posted one after the other and the balance is always the sum of the ledger. Lock order:
 * document sequence, then the supplier, then products and stock (backend CLAUDE.md).
 */
final class PostSupplierEntry
{
    /**
     * @param  string  $amount  signed (+ the shop owes more), at most 2 places, never zero, with the sign of its type
     * @param  CarbonImmutable  $on  the document's date
     * @param  string|null  $branchId  where the document was; null for an opening balance
     */
    public function handle(
        Supplier $lockedSupplier,
        LedgerType $type,
        string $amount,
        CarbonImmutable $on,
        ?string $branchId,
        string $sourceType,
        string $sourceId,
    ): SupplierLedgerEntry {
        if ($lockedSupplier->getConnection()->transactionLevel() === 0) {
            throw new LogicException('PostSupplierEntry must run inside a transaction.');
        }

        if (! $lockedSupplier->isLockedForPosting()) {
            throw new LogicException('PostSupplierEntry needs the supplier locked by Supplier::lockForPosting() in this transaction.');
        }

        $value = $this->amount($type, $amount);
        // The mark proves this transaction holds the lock, not that the instance is current: another instance may have
        // posted since, or a rolled-back savepoint may have left this one's balance behind. Read the row (already ours).
        $current = (string) Supplier::query()->whereKey($lockedSupplier->id)->lockForUpdate()->value('balance');
        $balance = BigDecimal::of($current)->plus($value);

        $entry = SupplierLedgerEntry::query()->create([
            'supplier_id' => $lockedSupplier->id,
            'type' => $type,
            'amount' => (string) $value,
            'balance_after' => (string) $balance,
            'branch_id' => $branchId,
            'source_type' => $sourceType,
            'source_id' => $sourceId,
            'occurred_on' => $on->toDateString(),
            'user_id' => Auth::id(),
        ]);

        Supplier::query()->whereKey($lockedSupplier->id)->update(['balance' => (string) $balance]);
        $lockedSupplier->forceFill(['balance' => (string) $balance])->syncOriginalAttribute('balance');

        return $entry;
    }

    private function amount(LedgerType $type, string $amount): BigDecimal
    {
        try {
            $value = BigDecimal::of($amount)->toScale(2);
        } catch (RoundingNecessaryException) {
            throw new LogicException("A ledger amount has at most 2 places: {$amount}.");
        }

        $sign = $value->getSign();

        if ($sign === 0 || ($type->sign() !== 0 && $sign !== $type->sign())) {
            throw new LogicException("A {$type->value} entry cannot be {$amount}.");
        }

        return $value;
    }
}
