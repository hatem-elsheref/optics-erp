<?php

declare(strict_types=1);

namespace App\Modules\Stock\Queries;

use App\Modules\Catalog\Enums\StockMode;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Stock\Data\StockFilters;
use App\Modules\Stock\Enums\StockStatus;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\JoinClause;

/**
 * What the stock list, its counts and the dashboard's low counts agree on: which variants a branch lists under each
 * status, and the SQL that says so. Variants are joined to their level as `l` and their product as `p`.
 */
final class StockRows
{
    public const QUANTITY = 'coalesce(l.quantity, 0)';

    public const REORDER_POINT = 'coalesce(l.reorder_point, product_variants.reorder_point, p.reorder_point)';

    public const ARCHIVED = '(product_variants.archived_at is not null or p.archived_at is not null)';

    /** Running low: some left of something still sold, at or under its reorder point (none: never low). */
    public const LOW = 'l.quantity > 0 and not '.self::ARCHIVED.' and l.quantity <= '.self::REORDER_POINT;

    /** Meant to be on the shelf even if it never was: still sold, stocked, with a reorder point of its own or the product's. */
    public const KEPT = 'not '.self::ARCHIVED.' and p.stock_mode = ?'
        .' and coalesce(product_variants.reorder_point, p.reorder_point) is not null';

    /**
     * The levels and what they are of, read in that order: a branch holds far fewer variants than the catalog has, and
     * left to choose, MySQL starts from the products and looks every variant up.
     *
     * @return Builder<ProductVariant>
     */
    public static function fromLevels(): Builder
    {
        return ProductVariant::query()
            ->from('stock_levels as l')
            ->straightJoin('product_variants', 'product_variants.id', '=', 'l.variant_id')
            ->straightJoin('products as p', 'p.id', '=', 'product_variants.product_id');
    }

    /**
     * The variants of one status in a branch (null: all that have a level there).
     *
     * @return Builder<ProductVariant>
     */
    public static function of(string $branchId, ?StockStatus $status): Builder
    {
        // Raw joins: each narrows to the branch itself. Only `out` lists variants without a level.
        $rows = $status === StockStatus::Out
            ? ProductVariant::query()
                ->join('products as p', 'p.id', '=', 'product_variants.product_id')
                ->leftJoin('stock_levels as l', fn (JoinClause $join) => $join
                    ->on('l.variant_id', '=', 'product_variants.id')
                    ->where('l.branch_id', $branchId))
            : self::fromLevels()->where('l.branch_id', $branchId);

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
    public static function narrow(Builder $rows, StockFilters $filters, ?StockSearch $search, bool $shelves = true): void
    {
        if ($filters->kind !== null) {
            $rows->where('p.kind', $filters->kind->value);
        }

        if ($filters->brandId !== null) {
            $rows->where('p.brand_id', $filters->brandId);
        }

        $search?->narrow($rows, $shelves);
    }
}
