<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Resources;

use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Modules\Suppliers\Support\PurchaseCosts;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An item of the purchase history (SupplierPurchases::byItem). `value` and `last_unit_cost` only with a right to costs.
 *
 * @property-read GoodsReceipt $resource
 */
final class PurchasedItemResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $row = $this->resource;
        /** @var ProductVariant $variant */
        $variant = $row->getRelation('variant');

        return [
            ...VariantSummary::of($variant),
            'quantity' => (int) $row->getAttribute('quantity'),
            'last_received_on' => (string) $row->getAttribute('last_received_on'),
            ...PurchaseCosts::for($request, fn (): array => [
                'value' => PurchaseCosts::money((string) $row->getAttribute('value')),
                'last_unit_cost' => (string) $row->getAttribute('last_unit_cost'),
            ]),
        ];
    }
}
