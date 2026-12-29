<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Queries;

use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Suppliers\Data\DateRange;
use App\Modules\Suppliers\Enums\ReceiptStatus;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Modules\Suppliers\Models\Supplier;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * What was bought from a supplier: the lines of its posted receipts, every branch, by `received_on`. Drafts and voided
 * receipts are left out; returns are not taken off (the statement shows them). `value` is what the lines cost after the
 * header discount and before tax, exactly what they came into stock at, summed to 4 places (the caller rounds).
 */
final class SupplierPurchases
{
    /** A line's odd unit, when it has one, cost `net_odd_unit_cost` instead of `net_unit_cost`. */
    private const VALUE = 'sum(l.net_unit_cost * (l.quantity - (l.net_odd_unit_cost is not null)) + coalesce(l.net_odd_unit_cost, 0))';

    /**
     * Newest month first: `month` (Y-m), `receipts`, `quantity`, `value`.
     *
     * @return LengthAwarePaginator<int, GoodsReceipt>
     */
    public function byMonth(Supplier $supplier, DateRange $range, int $perPage): LengthAwarePaginator
    {
        return $this->lines($supplier, $range)
            ->selectRaw("date_format(goods_receipts.received_on, '%Y-%m') as month, count(distinct goods_receipts.id) as receipts")
            ->selectRaw('sum(l.quantity) as quantity, '.self::VALUE.' as value')
            ->groupBy('month')
            ->orderByDesc('month')
            ->paginate($perPage);
    }

    /**
     * Last bought first: `variant_id`, `quantity`, `value`, `last_received_on`, `last_unit_cost` (as invoiced on the
     * newest line; only read `$withCosts`, null without), and the `variant` with its product.
     *
     * @return LengthAwarePaginator<int, GoodsReceipt>
     */
    public function byItem(Supplier $supplier, DateRange $range, int $perPage, bool $withCosts): LengthAwarePaginator
    {
        $page = $this->lines($supplier, $range)
            ->selectRaw('l.variant_id, sum(l.quantity) as quantity, '.self::VALUE.' as value')
            ->selectRaw('max(goods_receipts.received_on) as last_received_on')
            ->groupBy('l.variant_id')
            ->orderByDesc('last_received_on')->orderBy('l.variant_id')
            ->paginate($perPage);

        $ids = array_map(fn (GoodsReceipt $row): string => $row->getAttribute('variant_id'), $page->items());
        $variants = ProductVariant::query()->with('product')->whereKey($ids)->get()->keyBy('id');
        $costs = $withCosts ? $this->lastCosts($supplier, $range, $ids) : [];

        foreach ($page->items() as $row) {
            $id = $row->getAttribute('variant_id');
            $row->setRelation('variant', $variants->get($id));
            $row->setAttribute('last_unit_cost', $costs[$id] ?? null);
        }

        return $page;
    }

    /**
     * @param  list<string>  $variantIds
     * @return array<string, string> variant id => the unit cost on its newest line
     */
    private function lastCosts(Supplier $supplier, DateRange $range, array $variantIds): array
    {
        $ranked = $this->lines($supplier, $range)
            ->whereIn('l.variant_id', $variantIds)
            ->selectRaw('l.variant_id, l.unit_cost, row_number() over (partition by l.variant_id'
                .' order by goods_receipts.received_on desc, goods_receipts.posted_at desc, goods_receipts.id desc, l.id desc) as nth');

        return DB::query()->fromSub($ranked->toBase(), 'ranked')->where('nth', 1)->pluck('unit_cost', 'variant_id')->all();
    }

    /** @return Builder<GoodsReceipt> a row per line */
    private function lines(Supplier $supplier, DateRange $range): Builder
    {
        return GoodsReceipt::query()->acrossBranches()
            ->join('goods_receipt_lines as l', 'l.goods_receipt_id', '=', 'goods_receipts.id')
            ->where('goods_receipts.supplier_id', $supplier->id)
            ->where('goods_receipts.status', ReceiptStatus::Posted->value)
            ->when($range->from, fn (Builder $q, string $from) => $q->where('goods_receipts.received_on', '>=', $from))
            ->when($range->to, fn (Builder $q, string $to) => $q->where('goods_receipts.received_on', '<=', $to));
    }
}
