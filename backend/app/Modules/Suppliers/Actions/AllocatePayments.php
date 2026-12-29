<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Actions;

use App\Modules\Suppliers\Data\Allocation;
use App\Modules\Suppliers\Enums\ReceiptStatus;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Support\Receipt;
use App\Shared\Http\ApiError;
use Brick\Math\BigDecimal;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use LogicException;

/**
 * Puts what a supplier's payments have not yet been allocated against their posted receipts with something left
 * (total − paid − returned, spec §16.3), and keeps each receipt's `paid`. Shop-wide: payments and receipts of every
 * branch. Run inside the document's transaction with the supplier from Supplier::lockForPosting(): every writer of
 * payments, allocations, `paid` and `returned` holds that lock, so they take turns. Receipt rows are locked last, in id
 * order (backend CLAUDE.md lock order).
 *
 * Without `picked`: receipts oldest first (`received_on`, then number), each paid from the oldest payments first
 * (`paid_on`, then saving order). With `picked` (a payment's chosen receipts): exactly those amounts, funded only from
 * `fromPayment` — the payment just recorded, whose amount the caller checked covers them — and nothing else, so voiding
 * that payment reopens exactly what it picked; more than a receipt's left is `allocation_exceeds` (`params.left`) on
 * `allocations.<i>.amount`. An empty `picked` allocates nothing (the payment stays an advance).
 */
final class AllocatePayments
{
    /**
     * @param  list<Allocation>|null  $picked
     * @param  string|null  $fromPayment  required with `picked`: the only payment that funds them
     */
    public function toReceipts(Supplier $locked, ?array $picked = null, ?string $fromPayment = null): void
    {
        if (DB::transactionLevel() === 0 || ! $locked->isLockedForPosting()) {
            throw new LogicException('AllocatePayments needs the supplier locked by Supplier::lockForPosting() in this transaction.');
        }

        if ($picked !== null && $fromPayment === null) {
            throw new LogicException('Picked allocations are funded by one payment: pass its id.');
        }

        $funds = $this->unallocated($locked->id, $picked === null ? null : $fromPayment);

        if ($funds === [] || $picked === []) {
            return;
        }

        $ids = $picked === null ? null : array_map(fn (Allocation $allocation): string => $allocation->receiptId, $picked);
        $receipts = $this->lockReceipts($locked->id, $ids);
        $wanted = $picked === null ? $this->oldestFirst($receipts) : $this->asPicked($receipts, $picked);
        $this->write($wanted, $funds, strict: $picked !== null);
    }

    /**
     * Each posted payment's amount not yet allocated, above zero, oldest first; or only `$paymentId`'s. Locking reads:
     * they see what is committed now, whatever this transaction read before taking the supplier lock.
     *
     * @return list<array{id: string, free: BigDecimal}>
     */
    private function unallocated(string $supplierId, ?string $paymentId): array
    {
        $rows = DB::table('supplier_payments as p')
            ->leftJoin('supplier_payment_allocations as a', 'a.payment_id', '=', 'p.id')
            ->where('p.supplier_id', $supplierId)->where('p.status', 'posted')
            ->when($paymentId, fn ($q, string $id) => $q->where('p.id', strtolower($id)))
            ->groupBy('p.id', 'p.amount', 'p.paid_on', 'p.created_at')
            ->havingRaw('p.amount > coalesce(sum(a.amount), 0)')
            ->orderBy('p.paid_on')->orderBy('p.created_at')->orderBy('p.id')
            ->sharedLock()
            ->get(['p.id', DB::raw('p.amount - coalesce(sum(a.amount), 0) as free')]);
        $funds = [];

        foreach ($rows as $row) {
            $funds[] = ['id' => (string) $row->id, 'free' => BigDecimal::of((string) $row->free)];
        }

        return $funds;
    }

    /**
     * The supplier's posted receipts with something left (or the picked ones, whatever their state), locked in id order.
     *
     * @param  list<string>|null  $ids
     * @return array<string, Receipt>
     */
    private function lockReceipts(string $supplierId, ?array $ids): array
    {
        $query = DB::table('goods_receipts')->where('supplier_id', $supplierId);
        $ids === null
            ? $query->where('status', ReceiptStatus::Posted->value)->whereRaw('paid + returned < total')
            : $query->whereIn('id', array_map(strtolower(...), $ids));
        $receipts = [];

        $rows = $query->orderBy('id')->lockForUpdate()->get(['id', 'number', 'status', 'received_on', 'total', 'paid', 'returned']);

        foreach ($rows as $row) {
            $receipts[(string) $row->id] = new Receipt(
                id: (string) $row->id,
                number: (string) $row->number,
                posted: $row->status === ReceiptStatus::Posted->value,
                receivedOn: (string) $row->received_on,
                left: BigDecimal::of((string) $row->total)->minus((string) $row->paid)->minus((string) $row->returned),
            );
        }

        return $receipts;
    }

    /**
     * @param  array<string, Receipt>  $receipts
     * @return list<array{id: string, amount: BigDecimal}>
     */
    private function oldestFirst(array $receipts): array
    {
        usort($receipts, fn (Receipt $a, Receipt $b): int => [$a->receivedOn, $a->number, $a->id] <=> [$b->receivedOn, $b->number, $b->id]);

        return array_map(fn (Receipt $receipt): array => ['id' => $receipt->id, 'amount' => $receipt->left], $receipts);
    }

    /**
     * @param  array<string, Receipt>  $receipts
     * @param  list<Allocation>  $picked
     * @return list<array{id: string, amount: BigDecimal}>
     */
    private function asPicked(array $receipts, array $picked): array
    {
        $wanted = [];
        $left = [];

        foreach ($picked as $i => $allocation) {
            $receipt = $receipts[strtolower($allocation->receiptId)] ?? null;

            if ($receipt === null || ! $receipt->posted) {
                ApiError::make("allocations.{$i}.receipt_id", 'exists');
            }

            $left[$receipt->id] ??= $receipt->left;
            $amount = BigDecimal::of($allocation->amount);

            if ($amount->isGreaterThan($left[$receipt->id])) {
                ApiError::make("allocations.{$i}.amount", 'allocation_exceeds', ['left' => (string) $left[$receipt->id]]);
            }

            $left[$receipt->id] = $left[$receipt->id]->minus($amount);
            $wanted[] = ['id' => $receipt->id, 'amount' => $amount];
        }

        return $wanted;
    }

    /**
     * Pays each wanted amount from the funds in their order, then writes the allocations and the receipts' `paid`.
     *
     * @param  list<array{id: string, amount: BigDecimal}>  $wanted
     * @param  list<array{id: string, free: BigDecimal}>  $funds
     * @param  bool  $strict  every amount wanted must be funded (picked: the caller checked the payment covers them)
     */
    private function write(array $wanted, array $funds, bool $strict): void
    {
        /** @var array<string, BigDecimal> $pairs "payment receipt" => amount */
        $pairs = [];
        /** @var array<string, BigDecimal> $paid */
        $paid = [];
        $fund = 0;

        foreach ($wanted as $receipt) {
            $need = $receipt['amount'];

            while ($need->isPositive() && isset($funds[$fund])) {
                $free = $funds[$fund]['free'];
                $take = $need->isLessThan($free) ? $need : $free;
                $key = $funds[$fund]['id'].' '.$receipt['id'];
                $pairs[$key] = ($pairs[$key] ?? BigDecimal::zero())->plus($take);
                $paid[$receipt['id']] = ($paid[$receipt['id']] ?? BigDecimal::zero())->plus($take);
                $funds[$fund]['free'] = $free->minus($take);
                $need = $need->minus($take);
                $fund += $funds[$fund]['free']->isZero() ? 1 : 0;
            }

            if ($strict && $need->isPositive()) {
                throw new LogicException('The picked allocations are more than the supplier\'s unallocated payments.');
            }
        }

        if ($pairs === []) {
            return;
        }

        $now = now();
        $rows = [];

        foreach ($pairs as $key => $amount) {
            [$paymentId, $receiptId] = explode(' ', $key);
            $rows[] = ['id' => strtolower((string) Str::ulid()), 'payment_id' => $paymentId, 'goods_receipt_id' => $receiptId,
                'amount' => (string) $amount->toScale(2), 'created_at' => $now];
        }

        // A payment already on a receipt adds to its row (MySQL's row alias; `values()` is deprecated).
        foreach (array_chunk($rows, 1000) as $chunk) {
            DB::insert(
                'insert into supplier_payment_allocations (id, payment_id, goods_receipt_id, amount, created_at) values '
                    .implode(', ', array_fill(0, count($chunk), '(?, ?, ?, ?, ?)'))
                    .' as new on duplicate key update amount = supplier_payment_allocations.amount + new.amount',
                array_merge(...array_map(static fn (array $row): array => array_values($row), $chunk)),
            );
        }

        foreach ($paid as $receiptId => $amount) {
            DB::table('goods_receipts')->where('id', $receiptId)->update(['paid' => DB::raw('paid + '.$amount->toScale(2))]);
        }
    }
}
