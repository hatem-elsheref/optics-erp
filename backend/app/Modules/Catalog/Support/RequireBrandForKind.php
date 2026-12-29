<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Support;

use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Product;
use App\Shared\Http\ApiError;

/**
 * A product being saved with a new brand or a new kind: the brand must be for that kind (`brand_kind_mismatch` on
 * `brand_id`). Other changes leave a product's brand alone, so a brand's kinds changing never blocks editing a price.
 * Inside the saving transaction: the brand row is read with a shared lock, which UpdateBrandKinds waits on.
 */
final class RequireBrandForKind
{
    public static function check(Product $product): void
    {
        if ($product->brand_id === null || ($product->exists && ! $product->isDirty(['brand_id', 'kind']))) {
            return;
        }

        Brand::query()->whereKey($product->brand_id)->sharedLock()->value('id');

        if (! Brand::isFor($product->brand_id, $product->kind)) {
            ApiError::make('brand_id', 'brand_kind_mismatch');
        }
    }
}
