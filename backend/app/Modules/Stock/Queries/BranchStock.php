<?php

declare(strict_types=1);

namespace App\Modules\Stock\Queries;

use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Stock\Data\StockFilters;
use App\Modules\Stock\Enums\StockStatus;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Http\PageList;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator as Paginator;

/**
 * What the current branch holds: a row for every variant with a level there (it has moved, or was given a shelf or a
 * reorder point, at quantity 0), except archived ones with nothing left.
 * `status=out` also lists what never moved there but is meant to be kept: active variants of active stocked
 * products with a reorder point. The reorder point is the branch's, else the variant's, else the product's.
 *
 * Rows are variants with `quantity`, `avg_cost`, `effective_reorder_point` and `is_archived` selected beside them, and
 * `in_transit` (on its way here) set on the page's rows.
 *
 * What a search finds is StockSearch's; which rows each status lists is StockRows', the counts StockTotals'.
 */
final class BranchStock
{
    public function __construct(
        private readonly CurrentBranch $branch,
        private readonly StockInTransit $inTransit,
        private readonly StockTotals $totals,
    ) {}

    /**
     * A page of the list and, beside it, how many rows each status lists under the same search, kind and brand (the
     * status asked for is ignored). The counts are read first: they hold the page's total, so it is not counted twice.
     *
     * @return array{page: LengthAwarePaginator<int, ProductVariant>, counts: array{in: int, low: int, out: int}}
     */
    public function handle(StockFilters $filters, int $perPage = PageList::DEFAULT_SIZE): array
    {
        $typed = trim($filters->search ?? '');
        $search = $typed === '' ? null : StockSearch::find($typed, $this->branch->id());
        $totals = $this->totals->handle($this->branch->id(), $filters, $search);
        $total = $totals[$filters->status->value ?? 'all'];

        // `out` sorts most of the catalog (all that never moved), so it sorts ids alone and reads the page's rows after.
        $deferred = $filters->status === StockStatus::Out;
        $rows = StockRows::of($this->branch->id(), $filters->status)
            ->select('product_variants.id')->selectRaw(StockRows::QUANTITY.' as quantity');

        StockRows::narrow($rows, $filters, $search);

        if ($filters->sort->column !== 'quantity') {
            $rows->orderBy('p.name', $filters->sort->direction);

            if ($deferred) {
                $this->endingByName($rows, $filters, $search, Paginator::resolveCurrentPage() * $perPage);
            }
        } elseif (! $deferred) {
            // Every `out` row holds 0: by quantity they are in id order, which need not be sorted for.
            $rows->orderBy('quantity', $filters->sort->direction);
        }

        $rows->orderBy('product_variants.id');

        $page = $deferred
            ? $this->withRows($rows->paginate($perPage, total: $total), $filters->status)
            : $this->described($rows)->paginate($perPage, total: $total);
        $coming = $this->inTransit->toBranch($this->branch->id(), array_map(fn (ProductVariant $v): string => $v->id, $page->items()));

        foreach ($page->items() as $variant) {
            $variant->setAttribute('in_transit', $coming[$variant->id] ?? 0);
        }

        return ['page' => $page, 'counts' => ['in' => $totals['in'], 'low' => $totals['low'], 'out' => $totals['out']]];
    }

    /**
     * Keeps the `out` rows, in name order, to the names the page can reach: the name of the `$last`th product that has
     * such a row. Each of those products has at least one, so the first `$last` rows are all at names no later than its
     * own. Found by walking the products in order, so the rest of the catalog is neither read nor sorted.
     *
     * @param  Builder<ProductVariant>  $rows
     */
    private function endingByName(Builder $rows, StockFilters $filters, ?StockSearch $search, int $last): void
    {
        $listed = StockRows::of($this->branch->id(), StockStatus::Out)->whereColumn('product_variants.product_id', 'walked.id')
            ->selectRaw('1');
        StockRows::narrow($listed, $filters, $search);
        $direction = $filters->sort->direction;

        $name = Product::query()->from('products as walked')->whereExists($listed->toBase())
            ->orderBy('walked.name', $direction)->offset($last - 1)->limit(1)->value('walked.name');

        // Fewer such products than that: every name is reached.
        if ($name !== null) {
            $rows->where('p.name', $direction === 'desc' ? '>=' : '<=', $name);
        }
    }

    /**
     * What a row of the list shows, selected beside the variant.
     *
     * @param  Builder<ProductVariant>  $rows
     * @return Builder<ProductVariant>
     */
    private function described(Builder $rows): Builder
    {
        return $rows->addSelect('product_variants.*')
            ->addSelect('l.location', 'l.reorder_point as branch_reorder_point')
            ->selectRaw('coalesce(l.avg_cost, 0.0000) as avg_cost')
            ->selectRaw(StockRows::REORDER_POINT.' as effective_reorder_point')
            ->selectRaw(StockRows::ARCHIVED.' as is_archived')
            ->with('product.brand:id,name');
    }

    /**
     * The page's ids made into its rows, in the same order.
     *
     * @param  LengthAwarePaginator<int, ProductVariant>  $page
     * @return LengthAwarePaginator<int, ProductVariant>
     */
    private function withRows(LengthAwarePaginator $page, ?StockStatus $status): LengthAwarePaginator
    {
        $ids = collect($page->items())->map(fn (ProductVariant $variant): string => $variant->id);
        $found = $this->described(StockRows::of($this->branch->id(), $status)->selectRaw(StockRows::QUANTITY.' as quantity'))
            ->whereIn('product_variants.id', $ids->all())->get()->keyBy('id');

        return new Paginator(
            $ids->map(fn (string $id) => $found->get($id))->filter()->values(),
            $page->total(),
            $page->perPage(),
            $page->currentPage(),
        );
    }
}
