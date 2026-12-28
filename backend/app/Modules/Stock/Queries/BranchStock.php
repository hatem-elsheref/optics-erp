<?php

declare(strict_types=1);

namespace App\Modules\Stock\Queries;

use App\Modules\Catalog\Enums\StockMode;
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

/**
 * What the current branch holds: a row for every variant that has ever moved there, except archived ones with nothing
 * left. `status=out` also lists what never moved there but is meant to be kept: active variants of active stocked
 * products with a reorder point. The reorder point is the branch's, else the variant's, else the product's.
 *
 * Rows are variants with `quantity`, `avg_cost`, `effective_reorder_point` and `is_archived` selected beside them.
 *
 * A search finds a barcode or SKU exactly, a product code by its start and the name however its Arabic is written.
 */
final class BranchStock
{
    private const QUANTITY = 'coalesce(l.quantity, 0)';

    private const REORDER_POINT = 'coalesce(l.reorder_point, product_variants.reorder_point, p.reorder_point)';

    private const ARCHIVED = '(product_variants.archived_at is not null or p.archived_at is not null)';

    /** Running low: some left of something still sold, at or under its reorder point (none: never low). */
    private const LOW = 'l.quantity > 0 and not '.self::ARCHIVED.' and l.quantity <= '.self::REORDER_POINT;

    public function __construct(private readonly CurrentBranch $branch) {}

    /** @return LengthAwarePaginator<int, ProductVariant> */
    public function handle(StockFilters $filters, int $perPage = PageList::DEFAULT_SIZE): LengthAwarePaginator
    {
        $rows = $this->rows($filters->status)
            ->select('product_variants.*')
            ->selectRaw(self::QUANTITY.' as quantity')
            ->selectRaw('coalesce(l.avg_cost, 0.0000) as avg_cost')
            ->selectRaw(self::REORDER_POINT.' as effective_reorder_point')
            ->selectRaw(self::ARCHIVED.' as is_archived')
            ->with('product.brand:id,name');

        $this->narrow($rows, $filters);

        $column = $filters->sort->column === 'quantity' ? 'quantity' : 'p.name';

        return $rows->orderBy($column, $filters->sort->direction)->orderBy('product_variants.id')->paginate($perPage);
    }

    /** How many variants are running low in the current branch: the rows `status=low` lists. */
    public function lowCount(): int
    {
        return $this->rows(StockStatus::Low)->count();
    }

    /**
     * `lowCount()` of each of these branches, in one read; every branch asked for is there.
     *
     * @param  list<string>  $branchIds
     * @return array<string, int>
     */
    public function lowCountByBranch(array $branchIds): array
    {
        // Raw joins across the branches asked for: the caller says which the reader may see.
        $counts = ProductVariant::query()
            ->join('products as p', 'p.id', '=', 'product_variants.product_id')
            ->join('stock_levels as l', 'l.variant_id', '=', 'product_variants.id')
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
     * How many rows each status lists under the other filters (the status asked for is ignored), in one read.
     *
     * @return array{in: int, low: int, out: int}
     */
    public function counts(StockFilters $filters): array
    {
        // Every row any status may list: `out` alone takes in what never moved here.
        $rows = $this->rows(StockStatus::Out, anyQuantity: true);
        $this->narrow($rows, $filters);

        $counts = $rows->toBase()
            ->selectRaw('coalesce(sum(l.quantity > 0), 0) as in_count')
            ->selectRaw('coalesce(sum('.self::LOW.'), 0) as low_count')
            ->selectRaw(
                'coalesce(sum('.self::QUANTITY.' = 0 and (l.variant_id is not null'
                .' or (p.stock_mode = ? and '.self::REORDER_POINT.' is not null))), 0) as out_count',
                [StockMode::Stocked->value],
            )
            ->first();

        return [
            'in' => (int) ($counts->in_count ?? 0),
            'low' => (int) ($counts->low_count ?? 0),
            'out' => (int) ($counts->out_count ?? 0),
        ];
    }

    /**
     * The variants of one status (null: all that have moved here).
     *
     * @return Builder<ProductVariant>
     */
    private function rows(?StockStatus $status, bool $anyQuantity = false): Builder
    {
        $rows = ProductVariant::query()
            ->join('products as p', 'p.id', '=', 'product_variants.product_id')
            // A raw join: it narrows to the branch itself.
            ->leftJoin('stock_levels as l', fn (JoinClause $join) => $join
                ->on('l.variant_id', '=', 'product_variants.id')
                ->where('l.branch_id', $this->branch->id()))
            ->where(fn (Builder $query) => $query->where('l.quantity', '>', 0)->orWhereRaw('not '.self::ARCHIVED));

        if ($status !== StockStatus::Out) {
            $rows->whereNotNull('l.variant_id');
        }

        if ($anyQuantity) {
            return $rows;
        }

        match ($status) {
            StockStatus::In => $rows->where('l.quantity', '>', 0),
            StockStatus::Low => $rows->whereRaw(self::LOW),
            StockStatus::Out => $rows->whereRaw(self::QUANTITY.' = 0')
                ->where(fn (Builder $query) => $query->whereNotNull('l.variant_id')->orWhere(fn (Builder $never) => $never
                    ->where('p.stock_mode', StockMode::Stocked->value)
                    ->whereRaw(self::REORDER_POINT.' is not null'))),
            null => null,
        };

        return $rows;
    }

    /** @param  Builder<ProductVariant>  $rows */
    private function narrow(Builder $rows, StockFilters $filters): void
    {
        if ($filters->kind !== null) {
            $rows->where('p.kind', $filters->kind->value);
        }

        if ($filters->brandId !== null) {
            $rows->where('p.brand_id', $filters->brandId);
        }

        $search = trim($filters->search ?? '');

        if ($search !== '') {
            $this->search($rows, $search);
        }
    }

    /** @param  Builder<ProductVariant>  $rows */
    private function search(Builder $rows, string $search): void
    {
        $typed = Phone::asciiDigits($search);
        // Only what reads as a barcode: a name with digits in it must not be taken for one.
        $barcode = preg_match('/^[\p{Nd}\s-]+$/u', $search) === 1 ? Ean13::normalise($search) : null;
        $name = ArabicSearch::normalise($search);

        $rows->where(function (Builder $query) use ($typed, $barcode, $name): void {
            $query->where('product_variants.sku', $typed)->orWhere('p.code', 'like', addcslashes($typed, '%_\\').'%');

            if ($barcode !== null) {
                $query->orWhere('product_variants.barcode', $barcode);
            }

            if ($name !== '') {
                $query->orWhere('p.name_search', 'like', Like::contains($name));
            }
        });
    }
}
