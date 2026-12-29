<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Resources;

use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Modules\Suppliers\Support\PurchaseCosts;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A month of purchases (SupplierPurchases::byMonth). `value` only with a right to costs.
 *
 * @property-read GoodsReceipt $resource
 */
final class PurchasedMonthResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'month' => (string) $this->resource->getAttribute('month'),
            'receipts' => (int) $this->resource->getAttribute('receipts'),
            'quantity' => (int) $this->resource->getAttribute('quantity'),
            ...PurchaseCosts::for($request, fn (): array => [
                'value' => PurchaseCosts::money((string) $this->resource->getAttribute('value')),
            ]),
        ];
    }
}
