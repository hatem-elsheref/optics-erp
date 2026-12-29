<?php

declare(strict_types=1);

namespace App\Modules\Stock\Queries;

use App\Modules\Catalog\Enums\StockMode;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Stock\Data\StockFilters;
use App\Modules\Stock\Enums\StockStatus;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Database\Like;
use App\Shared\Documents\Ean13;
use App\Shared\Http\PageList;
use App\Shared\Phone\Phone;
use App\Shared\Text\ArabicSearch;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Pagination\LengthAwarePaginator as Paginator;
use Illuminate\Support\Facades\DB;

/**
 * What the current branch holds: a row for every variant with a level there (it has moved, or was given a shelf or a
 * reorder point, at quantity 0), except archived ones with nothing left.
 * `status=out` also lists what never moved there but is meant to be kept: active variants of active stocked
 * products with a reorder point. The reorder point is the branch's, else the variant's, else the product's.
 *
 * Rows are variants with `quantity`, `avg_cost`, `effective_reorder_point` and `is_archived` selected beside them.
 *
 * A search finds a barcode or SKU exactly, a product code by its start, the name however its Arabic is written, and
 * what sits on a shelf of this branch.
 */
final class BranchStock
{
    private const QUANTITY = 'coalesce(l.quantity, 0)';

    private const REORDER_POINT = 'coalesce(l.reorder_point, product_variants.reorder_point, p.reorder_point)';

    private const ARCHIVED = '(product_variants.archived_at is not null or p.archived_at is not null)';

    /** Running low: some left of something still sold, at or under its reorder point (none: never low). */
    private const LOW = 'l.quantity > 0 and not '.self::ARCHIVED.' and l.quantity <= '.self::REORDER_POINT;

    /** Meant to be on the shelf even if it never was: still sold, stocked, with a reorder point of its own or the product's. */
    private const KEPT = 'not '.self::ARCHIVED.' and p.stock_mode = ?'
        .' and coalesce(product_variants.reorder_point, p.reorder_point) is not null';

    public function __construct(private readonly CurrentBranch $branch) {}

    /**
     * A page of the list and, beside it, how many rows each status lists under the same search, kind and brand (the
     * status asked for is ignored). The counts are read first: they hold the page's total, so it is not counted twice.
     *
     * @return array{page: LengthAwarePaginator<int, ProductVariant>, counts: array{in: int, low: int, out: int}}
     */
    public function handle(StockFilters $filters, int $perPage = PageList::DEFAULT_SIZE): array
    {
        $totals = $this->totals($filters);
        $total = $totals[$filters->status->value ?? 'all'];

        // `out` sorts most of the catalog (all that never moved), so it sorts ids alone and reads the page's rows after.
        $deferred = $filters->status === StockStatus::Out;
        $rows = $this->rows($filters->status)->select('product_variants.id')->selectRaw(self::QUANTITY.' as quantity');

        $this->narrow($rows, $filters);

        if ($filters->sort->column !== 'quantity') {
            $rows->orderBy('p.name', $filters->sort->direction);

            if ($deferred) {
                $this->endingByName($rows, $filters, Paginator::resolveCurrentPage() * $perPage);
            }
        } elseif (! $deferred) {
            // Every `out` row holds 0: by quantity they are in id order, which need not be sorted for.
            $rows->orderBy('quantity', $filters->sort->direction);
        }

        $rows->orderBy('product_variants.id');

        $page = $deferred
            ? $this->withRows($rows->paginate($perPage, total: $total), $filters->status)
            : $this->described($rows)->paginate($perPage, total: $total);

        return ['page' => $page, 'counts' => ['in' => $totals['in'], 'low' => $totals['low'], 'out' => $totals['out']]];
    }

    /**
     * Keeps the `out` rows, in name order, to the names the page can reach: the name of the `$last`th product that has
     * such a row. Each of those products has at least one, so the first `$last` rows are all at names no later than its
     * own. Found by walking the products in order, so the rest of the catalog is neither read nor sorted.
     *
     * @param  Builder<ProductVariant>  $rows
     */
    private function endingByName(Builder $rows, StockFilters $filters, int $last): void
    {
        $listed = $this->rows(StockStatus::Out)->whereColumn('product_variants.product_id', 'walked.id')
            ->selectRaw('1');
        $this->narrow($listed, $filters);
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
            ->selectRaw(self::REORDER_POINT.' as effective_reorder_point')
            ->selectRaw(self::ARCHIVED.' as is_archived')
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
        $found = $this->described($this->rows($status)->selectRaw(self::QUANTITY.' as quantity'))
            ->whereIn('product_variants.id', $ids->all())->get()->keyBy('id');

        return new Paginator(
            $ids->map(fn (string $id) => $found->get($id))->filter()->values(),
            $page->total(),
            $page->perPage(),
            $page->currentPage(),
        );
    }

    /**
     * How many variants are running low in each of these branches (the rows `status=low` lists there), in one read; every
     * branch asked for is there.
     *
     * @param  list<string>  $branchIds
     * @return array<string, int>
     */
    public function lowCountByBranch(array $branchIds): array
    {
        // Raw joins across the branches asked for: the caller says which the reader may see.
        $counts = $this->fromLevels()
            ->whereIn('l.branch_id', $branchIds)
            ->whereRaw(self::LOW)
            ->groupBy('l.branch_id')
            ->selectRaw('l.branch_id, count(*) as total')
            ->toBase()
            ->pluck('total', 'branch_id');

        $result = [];

        foreach ($branchIds as $id) {
            $result[$id] = (int) ($counts[$id] ?? 0);
        }

        return $result;
    }

    /**
     * The levels and what they are of, read in that order: a branch holds far fewer variants than the catalog has, and
     * left to choose, MySQL starts from the products and looks every variant up.
     *
     * @return Builder<ProductVariant>
     */
    private function fromLevels(): Builder
    {
        return ProductVariant::query()
            ->from('stock_levels as l')
            ->straightJoin('product_variants', 'product_variants.id', '=', 'l.variant_id')
            ->straightJoin('products as p', 'p.id', '=', 'product_variants.product_id');
    }

    /**
     * What each status lists (`all`: every variant that has moved here). `out` is the empty levels plus what is meant to
     * be kept and never moved: all that is meant to be kept, less what of it has a level, so that the whole catalog is
     * never matched against the levels.
     *
     * @return array{all: int, in: int, low: int, out: int}
     */
    private function totals(StockFilters $filters): array
    {
        $levels = $this->rows(null);
        $this->narrow($levels, $filters);
        $kept = [StockMode::Stocked->value];

        $moved = $levels->toBase()
            ->selectRaw('count(*) as all_count')
            ->selectRaw('coalesce(sum(l.quantity > 0), 0) as in_count')
            ->selectRaw('coalesce(sum('.self::LOW.'), 0) as low_count')
            ->selectRaw('coalesce(sum(l.quantity = 0), 0) as empty_count')
            ->selectRaw('coalesce(sum('.self::KEPT.'), 0) as kept_count', $kept)
            ->first();

        $catalog = ProductVariant::query()
            ->join('products as p', 'p.id', '=', 'product_variants.product_id')
            ->whereRaw(self::KEPT, $kept);
        // What never moved has no shelf to be found by: the catalog, and what is taken off it, are matched without them.
        $this->narrow($catalog, $filters, shelves: false);
        $keptHere = (int) ($moved->kept_count ?? 0);

        if (trim($filters->search ?? '') !== '') {
            $byItem = $this->rows(null)->whereRaw(self::KEPT, $kept);
            $this->narrow($byItem, $filters, shelves: false);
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

    /**
     * The variants of one status (null: all that have moved here).
     *
     * @return Builder<ProductVariant>
     */
    private function rows(?StockStatus $status): Builder
    {
        $branch = $this->branch->id();

        // Raw joins: each narrows to the branch itself. Only `out` lists variants without a level.
        $rows = $status === StockStatus::Out
            ? ProductVariant::query()
                ->join('products as p', 'p.id', '=', 'product_variants.product_id')
                ->leftJoin('stock_levels as l', fn (JoinClause $join) => $join
                    ->on('l.variant_id', '=', 'product_variants.id')
                    ->where('l.branch_id', $branch))
            : $this->fromLevels()->where('l.branch_id', $branch);

        $rows->where(fn (Builder $query) => $query->where('l.quantity', '>', 0)->orWhereRaw('not '.self::ARCHIVED));

        match ($status) {
            StockStatus::In => $rows->where('l.quantity', '>', 0),
            StockStatus::Low => $rows->whereRaw(self::LOW),
            StockStatus::Out => $rows->whereRaw(self::QUANTITY.' = 0')
                ->where(fn (Builder $query) => $query->whereNotNull('l.variant_id')
                    ->orWhereRaw(self::KEPT, [StockMode::Stocked->value])),
            null => null,
        };

        return $rows;
    }

    /** @param  Builder<ProductVariant>  $rows */
    private function narrow(Builder $rows, StockFilters $filters, bool $shelves = true): void
    {
        if ($filters->kind !== null) {
            $rows->where('p.kind', $filters->kind->value);
        }

        if ($filters->brandId !== null) {
            $rows->where('p.brand_id', $filters->brandId);
        }

        $search = trim($filters->search ?? '');

        if ($search !== '') {
            $this->search($rows, $search, $shelves);
        }
    }

    /** @param  Builder<ProductVariant>  $rows */
    private function search(Builder $rows, string $search, bool $shelves): void
    {
        $typed = Phone::asciiDigits($search);
        // Only what reads as a barcode: a name with digits in it must not be taken for one.
        $barcode = preg_match('/^[\p{Nd}\s-]+$/u', $search) === 1 ? Ean13::normalise($search) : null;
        $name = ArabicSearch::normalise($search);

        $shelved = DB::table('stock_levels')->select('variant_id')
            ->where('branch_id', $this->branch->id())
            ->where('location', 'like', Like::contains($typed));

        $rows->where(function (Builder $query) use ($typed, $barcode, $name, $shelves, $shelved): void {
            $query->where('product_variants.sku', $typed)->orWhere('p.code', 'like', addcslashes($typed, '%_\\').'%');

            if ($shelves) {
                $query->orWhereIn('product_variants.id', $shelved);
            }

            if ($barcode !== null) {
                $query->orWhere('product_variants.barcode', $barcode);
            }

            if ($name !== '') {
                $query->orWhere('p.name_search', 'like', Like::contains($name));
            }
        });
    }
}
