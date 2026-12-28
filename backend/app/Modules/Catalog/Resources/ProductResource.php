<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Resources;

use App\Modules\Catalog\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A product's page. Needs what ShowProduct loads.
 *
 * @property-read Product $resource
 */
final class ProductResource extends JsonResource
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
            'description' => $product->description,
            'brand' => $product->brand === null ? null : (new BrandResource($product->brand))->toArray($request),
            'stock_mode' => $product->stock_mode->value,
            'price' => $product->price,
            'vat_rate' => $product->vat_rate,
            'eta_item_code' => $product->eta_item_code,
            'unit' => $product->unit,
            'reorder_point' => $product->reorder_point,
            'material' => $product->material?->value,
            'rim' => $product->rim?->value,
            'gender' => $product->gender?->value,
            'lens_design' => $product->lens_design?->value,
            'lens_index' => $product->lens_index?->value,
            'coatings' => $product->coatings,
            'replacement' => $product->replacement?->value,
            'pack_size' => $product->pack_size,
            'variants' => VariantResource::collection($product->variants)->resolve($request),
            'archived_at' => $product->archived_at?->toIso8601String(),
            'created_at' => $product->created_at?->toIso8601String(),
            'updated_at' => $product->updated_at?->toIso8601String(),
        ];
    }
}
