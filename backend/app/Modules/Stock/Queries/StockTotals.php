<?php

declare(strict_types=1);

namespace App\Modules\Stock\Queries;

use App\Modules\Catalog\Enums\StockMode;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Stock\Data\StockFilters;

/** How many rows the stock list shows under each status in a branch, under the same search, kind and brand. */
final class StockTotals
{
    /**
     * What each status lists (`all`: every variant that has a level here). `out` is the empty levels plus what is meant to
     * be kept and never moved: all that is meant to be kept, less what of it has a level, so that the whole catalog is
     * never matched against the levels.
     *
     * @return array{all: int, in: int, low: int, out: int}
     */
    public function handle(string $branchId, StockFilters $filters, ?StockSearch $search): array
    {
        $levels = StockRows::of($branchId, null);
        StockRows::narrow($levels, $filters, $search);
        $kept = [StockMode::Stocked->value];

        $moved = $levels->toBase()
            ->selectRaw('count(*) as all_count')
            ->selectRaw('coalesce(sum(l.quantity > 0), 0) as in_count')
            ->selectRaw('coalesce(sum('.StockRows::LOW.'), 0) as low_count')
            ->selectRaw('coalesce(sum(l.quantity = 0), 0) as empty_count')
            ->selectRaw('coalesce(sum('.StockRows::KEPT.'), 0) as kept_count', $kept)
            ->first();

        $catalog = ProductVariant::query()
            ->join('products as p', 'p.id', '=', 'product_variants.product_id')
            ->whereRaw(StockRows::KEPT, $kept);
        // What never moved has no shelf to be found by: the catalog, and what is taken off it, are matched without them.
        StockRows::narrow($catalog, $filters, $search, shelves: false);
        $keptHere = (int) ($moved->kept_count ?? 0);

        if ($search?->findsShelves()) {
            $byItem = StockRows::of($branchId, null)->whereRaw(StockRows::KEPT, $kept);
            StockRows::narrow($byItem, $filters, $search, shelves: false);
            $keptHere = $byItem->count();
        }

        $neverMoved = max(0, $catalog->count() - $keptHere);

        return [
            'all' => (int) ($moved->all_count ?? 0),
            'in' => (int) ($moved->in_count ?? 0),
            'low' => (int) ($moved->low_count ?? 0),
            'out' => (int) ($moved->empty_count ?? 0) + $neverMoved,
        ];
    }
}
