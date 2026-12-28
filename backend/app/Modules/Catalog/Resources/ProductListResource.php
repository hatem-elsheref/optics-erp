<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Resources;

use App\Modules\Catalog\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A row of the product list. Needs what SearchProducts loads and selects.
 *
 * @property-read Product $resource
 */
final class ProductListResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $product = $this->resource;

        return [
            'id' => $product->id,
            'code' => $product->code,
            'kind' => $product->kind->value,
            'name' => $product->name,
            'brand' => $product->brand === null ? null : (new BrandResource($product->brand))->toArray($request),
            'price' => $product->price,
            'stock_mode' => $product->stock_mode->value,
            'variants_count' => (int) $product->getAttribute('variants_count'),
            'quantity_here' => (int) $product->getAttribute('quantity_here'),
            'archived_at' => $product->archived_at?->toIso8601String(),
        ];
    }
}
