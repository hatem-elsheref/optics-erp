<?php

declare(strict_types=1);

namespace App\Modules\Stock\Queries;

use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Shared\Database\Like;
use App\Shared\Documents\Ean13;
use App\Shared\Phone\Phone;
use App\Shared\Text\ArabicSearch;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Facades\DB;

/**
 * What a stock search finds: a barcode or SKU exactly, a product code by its start, the name however its Arabic is
 * written, and what sits on a shelf of the branch (when one is given: a supplier's prices have none). The catalog is
 * matched first and the list and each of its counts filter by what was found: matched row by row in each of them, every
 * variant of a large shop is read to compare its product's name and code.
 */
final readonly class StockSearch
{
    /** Up to this many products their ids are listed; past it the list costs more than asking again in each query. */
    private const LISTED_PRODUCTS = 200;

    /**
     * @param  list<string>|QueryBuilder  $products  found by code or name: all their variants
     * @param  array<string, string>  $variants  found by SKU or barcode: variant id => its product's
     * @param  QueryBuilder|null  $shelved  the variants on a matching shelf; null when no shelf matches
     */
    private function __construct(
        private array|QueryBuilder $products,
        private array $variants,
        private ?QueryBuilder $shelved,
    ) {}

    public static function find(string $search, ?string $branchId = null): self
    {
        $typed = Phone::asciiDigits($search);
        // Only what reads as a barcode: a name with digits in it must not be taken for one.
        $barcode = preg_match('/^[\p{Nd}\s-]+$/u', $search) === 1 ? Ean13::normalise($search) : null;
        $name = ArabicSearch::normalise($search);

        $products = Product::query()
            ->where(function (Builder $query) use ($typed, $name): void {
                $query->where('code', 'like', addcslashes($typed, '%_\\').'%');

                if ($name !== '') {
                    $query->orWhere('name_search', 'like', Like::contains($name));
                }
            })
            ->select('id')->toBase();
        $listed = (clone $products)->limit(self::LISTED_PRODUCTS + 1)->pluck('id')->all();

        $variants = ProductVariant::query()
            ->where(function (Builder $query) use ($typed, $barcode): void {
                $query->where('sku', $typed);

                if ($barcode !== null) {
                    $query->orWhere('barcode', $barcode);
                }
            })
            ->pluck('product_id', 'id');

        $shelved = $branchId === null ? null : DB::table('stock_levels')->select('variant_id')
            ->where('branch_id', $branchId)
            ->where('location', 'like', Like::contains($typed));

        return new self(
            count($listed) > self::LISTED_PRODUCTS ? $products : $listed,
            $variants->all(),
            $shelved !== null && (clone $shelved)->exists() ? $shelved : null,
        );
    }

    /** Whether a row can be found by its shelf alone. */
    public function findsShelves(): bool
    {
        return $this->shelved !== null;
    }

    /**
     * Keeps what was found. Without `$shelves`, what was found by the item alone.
     *
     * @param  Builder<ProductVariant>  $rows
     */
    public function narrow(Builder $rows, bool $shelves = true): void
    {
        $products = $this->products instanceof QueryBuilder ? clone $this->products : $this->products;

        $rows->where(function (Builder $query) use ($products, $shelves): void {
            // By the variant's own column, which its index on product, archived and reorder point starts with.
            $query->whereIn('product_variants.product_id', $products);

            if ($this->variants !== []) {
                $query->orWhere(fn (Builder $one) => $one
                    ->whereIn('product_variants.product_id', array_values(array_unique($this->variants)))
                    ->whereIn('product_variants.id', array_keys($this->variants)));
            }

            if ($shelves && $this->shelved !== null) {
                $query->orWhereIn('product_variants.id', clone $this->shelved);
            }
        });
    }
}
