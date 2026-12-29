<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Resources;

use App\Modules\Suppliers\Models\SupplierVariantPrice;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @property-read SupplierVariantPrice $resource */
final class SupplierPriceResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'variant_id' => $this->resource->variant_id,
            'last_unit_cost' => $this->resource->last_unit_cost,
            'last_received_on' => $this->resource->last_received_on->toDateString(),
        ];
    }
}
