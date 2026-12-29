<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Queries;

use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Stock\Queries\StockSearch;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Models\SupplierVariantPrice;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;

/** The last prices paid to a supplier (those never bought from it are left out). */
final class SupplierPrices
{
    /**
     * For the variants asked.
     *
     * @param  list<string>  $variantIds
     * @return Collection<int, SupplierVariantPrice>
     */
    public function forVariants(Supplier $supplier, array $variantIds): Collection
    {
        return SupplierVariantPrice::query()->where('supplier_id', $supplier->id)->whereIn('variant_id', $variantIds)
            ->orderBy('variant_id')->get();
    }

    /**
     * Everything bought from it, last bought first: variants with their product, `last_unit_cost` and
     * `last_received_on`. The search is the stock list's (SKU or barcode, product code, name).
     *
     * @return LengthAwarePaginator<int, ProductVariant>
     */
    public function search(Supplier $supplier, ?string $search, int $perPage): LengthAwarePaginator
    {
        $query = ProductVariant::query()
            ->join('supplier_variant_prices as p', 'p.variant_id', '=', 'product_variants.id')
            ->where('p.supplier_id', $supplier->id)
            ->select('product_variants.*', 'p.last_unit_cost', 'p.last_received_on')
            ->with('product');

        if ($search !== null) {
            StockSearch::find($search)->narrow($query);
        }

        return $query->orderByDesc('p.last_received_on')->orderBy('product_variants.id')->paginate($perPage);
    }
}
