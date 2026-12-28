<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Queries;

use App\Modules\Catalog\Models\Product;

/** A product with what its page shows: the brand and every variant, archived ones too, oldest first. */
final class ShowProduct
{
    public function handle(Product $product): Product
    {
        $product->load(['brand:id,name', 'variants' => fn ($query) => $query->orderBy('created_at')->orderBy('id')]);

        // A variant's label and price come from its product.
        foreach ($product->variants as $variant) {
            $variant->setRelation('product', $product);
        }

        return $product;
    }
}
