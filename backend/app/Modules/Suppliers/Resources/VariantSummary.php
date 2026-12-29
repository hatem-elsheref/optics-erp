<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Resources;

use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Catalog\Support\VariantLabel;

/** The item a supplier's line is about, as `variant` and `product` keys. Needs the variant's `product`. */
final class VariantSummary
{
    /** @return array{variant: array<string, mixed>, product: array<string, mixed>} */
    public static function of(ProductVariant $variant): array
    {
        $product = $variant->product;

        return [
            'variant' => [
                'id' => $variant->id,
                'sku' => $variant->sku,
                'barcode' => $variant->barcode,
                'label' => VariantLabel::for($product->kind, $variant),
                'archived_at' => $variant->archived_at?->toIso8601String(),
            ],
            'product' => [
                'id' => $product->id,
                'code' => $product->code,
                'name' => $product->name,
                'kind' => $product->kind->value,
                'archived_at' => $product->archived_at?->toIso8601String(),
            ],
        ];
    }
}
