<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Resources;

use App\Modules\Catalog\Models\ProductVariant;
use Brick\Math\BigDecimal;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A row of the last-prices search (SupplierPrices::search), the item named. The whole list is behind the cost right.
 *
 * @property-read ProductVariant $resource
 */
final class SupplierItemPriceResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $variant = $this->resource;

        return [
            'variant_id' => $variant->id,
            ...VariantSummary::of($variant),
            'last_unit_cost' => (string) BigDecimal::of((string) $variant->getAttribute('last_unit_cost'))->toScale(4),
            'last_received_on' => CarbonImmutable::parse($variant->getAttribute('last_received_on'))->toDateString(),
        ];
    }
}
