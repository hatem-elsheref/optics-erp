<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Queries;

use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Models\SupplierVariantPrice;
use Illuminate\Database\Eloquent\Collection;

/** The last prices paid to a supplier for the variants asked (those never bought from it are left out). */
final class SupplierPrices
{
    /**
     * @param  list<string>  $variantIds
     * @return Collection<int, SupplierVariantPrice>
     */
    public function forVariants(Supplier $supplier, array $variantIds): Collection
    {
        return SupplierVariantPrice::query()->where('supplier_id', $supplier->id)->whereIn('variant_id', $variantIds)
            ->orderBy('variant_id')->get();
    }
}
