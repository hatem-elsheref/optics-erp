<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Queries;

use App\Modules\Catalog\Data\ProductFilters;
use App\Modules\Catalog\Enums\StockMode;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Database\Like;
use App\Shared\Documents\Ean13;
use App\Shared\Http\PageList;
use App\Shared\Phone\Phone;
use App\Shared\Text\ArabicSearch;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Facades\DB;

/**
 * The product list and its search, newest first; archived products only when asked.
 *
 * A search finds a variant's barcode (as a scanner or a person types it) or SKU exactly, a product code by its start,
 * and the name however its Arabic letters are written; an exact barcode or SKU comes first, then codes, then names.
 *
 * Stock is the current branch's: `quantity_here` on each row, and the `stock` filter. `in`: something is there; `out`:
 * nothing is; `low`: a variant still in use has some, at or under its reorder point (the branch's, else the variant's,
 * else the product's). Without a current branch everything is out. A lens ordered from the lab holds no stock: no `stock`
 * value finds it.
 *
 * Each row also gets `low_here`: how many of its variants are running low here (none for an archived product).
 */
final class SearchProducts
{
    public function __construct(private readonly CurrentBranch $branch) {}

    /** @return LengthAwarePaginator<int, Product> */
    public function handle(ProductFilters $filters, int $perPage = PageList::DEFAULT_SIZE): LengthAwarePaginator
    {
        $products = Product::query()
            ->select('products.*')
            ->withCount(['variants' => fn (Builder $variants) => $variants->whereNull('archived_at')])
            ->with('brand:id,name');

        $filters->archived ? $products->whereNotNull('archived_at') : $products->whereNull('archived_at');

        if ($filters->kind !== null) {
            $products->where('kind', $filters->kind->value);
        }

        if ($filters->brandId !== null) {
            $products->where('brand_id', $filters->brandId);
        }

        $this->stock($products, $filters->stock);
        $search = trim($filters->search ?? '');

        if ($search !== '') {
            $this->search($products, $search);
        }

        return $products->orderByDesc('created_at')->orderByDesc('id')->paginate($perPage);
    }

    /**
     * @param  Builder<Product>  $products
     * @param  'in'|'low'|'out'|null  $filter
     */
    private function stock(Builder $products, ?string $filter): void
    {
        // A lens ordered from the lab holds no stock, so it is neither in, low nor out.
        if ($filter !== null) {
            $products->where('stock_mode', StockMode::Stocked->value);
        }

        if (! $this->branch->has()) {
            $products->selectRaw('0 as quantity_here, 0 as low_here');

            if ($filter === 'in' || $filter === 'low') {
                $products->whereRaw('0 = 1');
            }

            return;
        }

        // Joined once, one row per product, so that one read of the levels serves the column and the filter.
        $products->leftJoinSub($this->levels(), 'here', 'here.product_id', '=', 'products.id')
            ->selectRaw('coalesce(here.quantity, 0) as quantity_here, coalesce(here.low, 0) as low_here');

        match ($filter) {
            'in' => $products->where('here.quantity', '>', 0),
            'out' => $products->whereRaw('coalesce(here.quantity, 0) = 0'),
            'low' => $products->where('here.low', '>', 0),
            null => null,
        };
    }

    /** Per product, what the current branch holds and how many of its variants are running low. */
    private function levels(): QueryBuilder
    {
        return DB::table('stock_levels as l')
            ->join('product_variants as v', 'v.id', '=', 'l.variant_id')
            ->join('products as p', 'p.id', '=', 'v.product_id')
            ->where('l.branch_id', $this->branch->id())
            ->groupBy('v.product_id')
            ->select('v.product_id')
            ->selectRaw('sum(l.quantity) as quantity')
            ->selectRaw('sum(p.archived_at is null and v.archived_at is null and l.quantity > 0'
                .' and l.quantity <= coalesce(l.reorder_point, v.reorder_point, p.reorder_point)) as low');
    }

    /** @param  Builder<Product>  $products */
    private function search(Builder $products, string $search): void
    {
        $typed = Phone::asciiDigits($search);
        // Only what reads as a barcode: a name with digits in it must not be taken for one.
        $barcode = preg_match('/^[\p{Nd}\s-]+$/u', $search) === 1 ? Ean13::normalise($search) : null;
        $name = ArabicSearch::normalise($search);
        $prefix = addcslashes($typed, '%_\\').'%';

        $exact = ProductVariant::query()
            ->whereColumn('product_variants.product_id', 'products.id')
            ->where(function (Builder $variants) use ($typed, $barcode): void {
                $variants->where('sku', $typed);

                if ($barcode !== null) {
                    $variants->orWhere('barcode', $barcode);
                }
            })
            ->toBase();

        $products->where(function (Builder $query) use ($exact, $prefix, $name): void {
            $query->whereExists($exact)->orWhere('code', 'like', $prefix);

            if ($name !== '') {
                $query->orWhere('name_search', 'like', Like::contains($name));
            }
        });

        $products->orderByRaw(
            'case when exists ('.$exact->toSql().') then 0 when code like ? then 1 else 2 end',
            [...$exact->getBindings(), $prefix],
        );
    }
}
