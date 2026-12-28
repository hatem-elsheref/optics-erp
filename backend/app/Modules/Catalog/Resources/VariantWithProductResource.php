<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Resources;

use App\Modules\Catalog\Models\ProductVariant;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A `VariantResource` met away from its product page (a scan, a label): plus what product it is. Needs
 * `product.brand`.
 *
 * @property-read ProductVariant $resource
 */
final class VariantWithProductResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $product = $this->resource->product;

        return [
            ...(new VariantResource($this->resource))->resolve($request),
            'product' => [
                'id' => $product->id,
                'name' => $product->name,
                'kind' => $product->kind->value,
                'archived_at' => $product->archived_at?->toIso8601String(),
                'brand' => $product->brand === null ? null : (new BrandResource($product->brand))->toArray($request),
            ],
        ];
    }
}
