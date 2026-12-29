<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Support;

use App\Modules\Suppliers\Models\GoodsReceiptLine;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

/**
 * The last price paid to a supplier per variant (`supplier_variant_prices`): the line's unit cost as invoiced (before
 * the header discount), what the next receipt's form starts from. A receipt dated before the one already recorded does
 * not replace it. Called while posting, under the supplier's lock, which every writer of its prices holds.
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
}
