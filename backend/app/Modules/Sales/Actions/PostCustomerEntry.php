<?php

declare(strict_types=1);

namespace App\Modules\Sales\Actions;

use App\Modules\Customers\Models\Customer;
use App\Modules\Sales\Enums\CustomerLedgerType;
use App\Modules\Sales\Models\CustomerLedgerEntry;
use Brick\Math\BigDecimal;
use Brick\Math\Exception\RoundingNecessaryException;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Auth;
use LogicException;

/**
 * The only writer of `customer_ledger` and `customers.balance`. Call it inside the transaction that saves the document,
 * with the customer from Customer::lockForPosting() in that same transaction: the row stays locked until it ends, so two
 * documents of one customer are posted one after the other and the balance is always the sum of the ledger. Lock order:
 * document sequence, shift, then the customer, then invoices, products and stock (backend CLAUDE.md).
 */
final class PostCustomerEntry
{
    /**
     * @param  string  $amount  signed (+ the customer owes more), at most 2 places, never zero, with the sign of its type
     * @param  CarbonImmutable  $on  the document's date
     * @param  string|null  $branchId  where the document was; null for an opening balance
     */
    public function handle(
        Customer $lockedCustomer,
        CustomerLedgerType $type,
        string $amount,
        CarbonImmutable $on,
        ?string $branchId,
        string $sourceType,
        string $sourceId,
    ): CustomerLedgerEntry {
        if ($lockedCustomer->getConnection()->transactionLevel() === 0) {
            throw new LogicException('PostCustomerEntry must run inside a transaction.');
        }

        if (! $lockedCustomer->isLockedForPosting()) {
            throw new LogicException('PostCustomerEntry needs the customer locked by Customer::lockForPosting() in this transaction.');
        }

        $value = $this->amount($type, $amount);
        // The mark proves this transaction holds the lock, not that the instance is current: another instance may have
        // posted since, or a rolled-back savepoint may have left this one's balance behind. Read the row (already ours).
        $current = (string) Customer::query()->whereKey($lockedCustomer->id)->lockForUpdate()->value('balance');
        $balance = BigDecimal::of($current)->plus($value);

        $entry = CustomerLedgerEntry::query()->create([
            'customer_id' => $lockedCustomer->id,
            'type' => $type,
            'amount' => (string) $value,
            'balance_after' => (string) $balance,
            'branch_id' => $branchId,
            'source_type' => $sourceType,
            'source_id' => $sourceId,
            'occurred_on' => $on->toDateString(),
            'user_id' => Auth::id(),
        ]);

        // A query-builder update: the balance is not a customer edit (no `updated_at`, no model hooks).
        Customer::query()->whereKey($lockedCustomer->id)->toBase()->update(['balance' => (string) $balance]);
        $lockedCustomer->forceFill(['balance' => (string) $balance])->syncOriginalAttribute('balance');

        return $entry;
    }

    private function amount(CustomerLedgerType $type, string $amount): BigDecimal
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
