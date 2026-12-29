<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Support;

use Brick\Math\BigDecimal;
use Illuminate\Support\Facades\DB;

/**
 * Taking allocations back, the other half of AllocatePayments, keeping each receipt's `paid` = Σ its allocations. Run
 * inside the writer's transaction with the supplier locked (Supplier::lockForPosting), like AllocatePayments.
 */
final class Allocations
{
    /**
     * Gives back what a receipt now has paid beyond what it owes (a linked return lowered it): from its newest payments
     * first. The receipt must be locked by the caller. Returns what was freed.
     */
    public static function releaseExcess(string $receiptId): BigDecimal
    {
        // Locking reads throughout: they see what is committed now, whatever this transaction read before.
        $row = DB::table('goods_receipts')->where('id', $receiptId)->lockForUpdate()->first(['paid', 'returned', 'total']);
        $excess = BigDecimal::of((string) $row?->paid)->plus((string) $row?->returned)->minus((string) $row?->total);

        if (! $excess->isPositive()) {
            return BigDecimal::zero();
        }

        $allocations = DB::table('supplier_payment_allocations as a')
            ->join('supplier_payments as p', 'p.id', '=', 'a.payment_id')
            ->where('a.goods_receipt_id', $receiptId)
            ->orderByDesc('p.paid_on')->orderByDesc('p.created_at')->orderByDesc('p.id')
            ->lockForUpdate()
            ->get(['a.id', 'a.amount']);
        $left = $excess;

        foreach ($allocations as $allocation) {
            if (! $left->isPositive()) {
                break;
            }

            $amount = BigDecimal::of((string) $allocation->amount);
            $take = $amount->isLessThan($left) ? $amount : $left;
            $rest = $amount->minus($take);
            $rest->isZero()
                ? DB::table('supplier_payment_allocations')->where('id', $allocation->id)->delete()
                : DB::table('supplier_payment_allocations')->where('id', $allocation->id)->update(['amount' => (string) $rest->toScale(2)]);
            $left = $left->minus($take);
        }

        $freed = $excess->minus($left);
        DB::table('goods_receipts')->where('id', $receiptId)->update(['paid' => DB::raw('paid - '.$freed->toScale(2))]);

        return $freed;
    }

    /**
     * Removes all of a payment's allocations and lowers its receipts' `paid`, locking those receipts in id order.
     * Returns what was released.
     */
    public static function removePayment(string $paymentId): BigDecimal
    {
        $amounts = DB::table('supplier_payment_allocations')->where('payment_id', $paymentId)
            ->lockForUpdate()->pluck('amount', 'goods_receipt_id');

        if ($amounts->isEmpty()) {
            return BigDecimal::zero();
        }

        $receiptIds = $amounts->keys()->map(fn (mixed $id): string => (string) $id)->sort()->values()->all();
        DB::table('goods_receipts')->whereIn('id', $receiptIds)->orderBy('id')->lockForUpdate()->get(['id']);
        DB::table('supplier_payment_allocations')->where('payment_id', $paymentId)->delete();
        $released = BigDecimal::zero();

        foreach ($amounts as $receiptId => $amount) {
            $value = BigDecimal::of((string) $amount)->toScale(2);
            DB::table('goods_receipts')->where('id', $receiptId)->update(['paid' => DB::raw('paid - '.$value)]);
            $released = $released->plus($value);
        }

        return $released;
    }
}
