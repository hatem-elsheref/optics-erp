<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Resources;

use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Catalog\Support\VariantLabel;
use App\Shared\Optics\OpticalRanges;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One variant. Needs its `product` relation. `price` is what it sells for, `price_override` its own if it has one.
 * Never a cost: that is on stock levels. `quantity_here`, `stock_status` and `location_here` only when ShowProduct set them.
 *
 * @property-read ProductVariant $resource
 */
final class VariantResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $variant = $this->resource;

        return [
            'id' => $variant->id,
            'sku' => $variant->sku,
            'barcode' => $variant->barcode,
            'barcode_source' => $variant->barcode_source?->value,
            'label' => VariantLabel::for($variant->product->kind, $variant),
            'color_name' => $variant->color_name,
            'color_code' => $variant->color_code,
            'eye_size' => $variant->eye_size,
            'bridge' => $variant->bridge,
            'temple' => $variant->temple,
            'sph' => OpticalRanges::format($variant->sph, 'sph'),
            'cyl' => OpticalRanges::format($variant->cyl, 'cyl'),
            'axis' => $variant->axis,
            'add' => OpticalRanges::format($variant->add, 'add'),
            'bc' => OpticalRanges::format($variant->bc, 'bc'),
            'dia' => OpticalRanges::format($variant->dia, 'dia'),
            'variant_label' => $variant->variant_label,
            'price' => $variant->effectivePrice(),
            'price_override' => $variant->price,
            'reorder_point' => $variant->reorder_point,
            'archived_at' => $variant->archived_at?->toIso8601String(),
            ...array_intersect_key($variant->getAttributes(), ['quantity_here' => true, 'stock_status' => true, 'location_here' => true]),
        ];
    }
}
