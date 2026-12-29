<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Support;

use App\Modules\Suppliers\Enums\ReceiptStatus;
use App\Modules\Suppliers\Models\GoodsReceiptLine;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

/**
 * The last price paid to a supplier per variant (`supplier_variant_prices`): the line's unit cost as invoiced (before
 * the header discount), what the next receipt's form starts from. A receipt dated before the one already recorded does
 * not replace it, and a voided receipt's prices are worked out again from those left. Called while posting and voiding,
 * under the supplier's lock, which every writer of its prices holds.
 */
final class LastPrices
{
    /** @param  Collection<int, GoodsReceiptLine>  $lines */
    public static function record(string $supplierId, Collection $lines, CarbonImmutable $on): void
    {
        // The last line of a variant entered twice wins.
        $costs = $lines->mapWithKeys(fn (GoodsReceiptLine $line): array => [$line->variant_id => $line->unit_cost])->all();
        $newer = DB::table('supplier_variant_prices')->where('supplier_id', $supplierId)
            ->whereIn('variant_id', array_keys($costs))->where('last_received_on', '>', $on->toDateString())
            ->lockForUpdate()->pluck('variant_id')->flip();
        $now = now();
        $rows = [];

        foreach ($costs as $variantId => $cost) {
            if (! $newer->has($variantId)) {
                $rows[] = ['supplier_id' => $supplierId, 'variant_id' => $variantId, 'last_unit_cost' => $cost,
                    'last_received_on' => $on->toDateString(), 'updated_at' => $now];
            }
        }

        if ($rows !== []) {
            DB::table('supplier_variant_prices')
                ->upsert($rows, ['supplier_id', 'variant_id'], ['last_unit_cost', 'last_received_on', 'updated_at']);
        }
    }

    /**
     * The prices of a voided receipt's variants, from the lines of the supplier's posted receipts in every branch: the
     * newest by `received_on`, then saving order (the last line of a variant entered twice); no row when none is left.
     * Call it once the receipt is marked void.
     *
     * @param  Collection<int, GoodsReceiptLine>  $lines  the voided receipt's
     */
    public static function recompute(string $supplierId, Collection $lines): void
    {
        $ids = $lines->pluck('variant_id')->unique()->sort()->values()->all();
        $prices = DB::table('supplier_variant_prices')->where('supplier_id', $supplierId)->whereIn('variant_id', $ids);
        (clone $prices)->orderBy('variant_id')->lockForUpdate()->pluck('variant_id');

        $ranked = DB::table('goods_receipts as r')
            ->join('goods_receipt_lines as l', 'l.goods_receipt_id', '=', 'r.id')
            ->where('r.supplier_id', $supplierId)
            ->where('r.status', ReceiptStatus::Posted->value)
            ->whereIn('l.variant_id', $ids)
            ->selectRaw('l.variant_id, l.unit_cost, r.received_on, row_number() over (partition by l.variant_id'
                .' order by r.received_on desc, r.created_at desc, r.id desc, l.id desc) as nth');
        $now = now();
        $rows = DB::query()->fromSub($ranked, 'ranked')->where('nth', 1)->get()
            ->map(fn (object $line): array => ['supplier_id' => $supplierId, 'variant_id' => $line->variant_id,
                'last_unit_cost' => $line->unit_cost, 'last_received_on' => $line->received_on, 'updated_at' => $now])
            ->all();

        if ($rows !== []) {
            DB::table('supplier_variant_prices')
                ->upsert($rows, ['supplier_id', 'variant_id'], ['last_unit_cost', 'last_received_on', 'updated_at']);
        }

        $prices->whereNotIn('variant_id', array_column($rows, 'variant_id'))->delete();
    }
}
