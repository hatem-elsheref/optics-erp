<?php

declare(strict_types=1);

namespace App\Modules\Stock\Queries;

use App\Modules\Stock\Data\StockFilters;
use App\Modules\Stock\Enums\StockStatus;
use App\Modules\Stock\Models\StockLevel;
use App\Shared\Database\Like;
use App\Shared\Documents\Ean13;
use App\Shared\Http\PageList;
use App\Shared\Phone\Phone;
use App\Shared\Text\ArabicSearch;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

/**
 * What the current branch holds: a row for every variant that has ever moved there, except archived ones with nothing
 * left. The reorder point is the branch's, else the variant's, else the product's (`effective_reorder_point`).
 *
 * A search finds a barcode or SKU exactly, a product code by its start and the name however its Arabic is written.
 */
final class BranchStock
{
    private const REORDER_POINT = 'coalesce(stock_levels.reorder_point, v.reorder_point, p.reorder_point)';

    private const ARCHIVED = '(v.archived_at is not null or p.archived_at is not null)';

    /** @return LengthAwarePaginator<int, StockLevel> */
    public function handle(StockFilters $filters, int $perPage = PageList::DEFAULT_SIZE): LengthAwarePaginator
    {
        $levels = $this->levels()
            ->select('stock_levels.*')
            ->selectRaw(self::REORDER_POINT.' as effective_reorder_point')
            ->selectRaw(self::ARCHIVED.' as is_archived')
            ->with('variant.product.brand:id,name')
            ->where(fn (Builder $query) => $query->where('stock_levels.quantity', '>', 0)->orWhereRaw('not '.self::ARCHIVED));

        if ($filters->kind !== null) {
            $levels->where('p.kind', $filters->kind->value);
        }

        if ($filters->brandId !== null) {
            $levels->where('p.brand_id', $filters->brandId);
        }

        match ($filters->status) {
            StockStatus::In => $levels->where('stock_levels.quantity', '>', 0),
            StockStatus::Out => $levels->where('stock_levels.quantity', 0),
            StockStatus::Low => $levels->where('stock_levels.quantity', '>', 0)
                ->whereRaw('not '.self::ARCHIVED)
                ->whereRaw('stock_levels.quantity <= '.self::REORDER_POINT),
            null => null,
        };

        $search = trim($filters->search ?? '');

        if ($search !== '') {
            $this->search($levels, $search);
        }

        $column = $filters->sort->column === 'quantity' ? 'stock_levels.quantity' : 'p.name';

        return $levels->orderBy($column, $filters->sort->direction)->orderBy('stock_levels.variant_id')->paginate($perPage);
    }

    /**
     * How many variants still in use are at or under their reorder point in the current branch, those with nothing left
     * included: what needs ordering.
     */
    public function reorderCount(): int
    {
        return $this->levels()
            ->whereRaw('not '.self::ARCHIVED)
            ->whereRaw('stock_levels.quantity <= '.self::REORDER_POINT)
            ->count();
    }

    /** @return Builder<StockLevel> */
    private function levels(): Builder
    {
        return StockLevel::query()
            ->join('product_variants as v', 'v.id', '=', 'stock_levels.variant_id')
            ->join('products as p', 'p.id', '=', 'v.product_id');
    }

    /** @param  Builder<StockLevel>  $levels */
    private function search(Builder $levels, string $search): void
    {
        $typed = Phone::asciiDigits($search);
        // Only what reads as a barcode: a name with digits in it must not be taken for one.
        $barcode = preg_match('/^[\p{Nd}\s-]+$/u', $search) === 1 ? Ean13::normalise($search) : null;
        $name = ArabicSearch::normalise($search);

        $levels->where(function (Builder $query) use ($typed, $barcode, $name): void {
            $query->where('v.sku', $typed)->orWhere('p.code', 'like', addcslashes($typed, '%_\\').'%');

            if ($barcode !== null) {
                $query->orWhere('v.barcode', $barcode);
            }

            if ($name !== '') {
                $query->orWhere('p.name_search', 'like', Like::contains($name));
            }
        });
    }
}
