<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Resources;

use App\Modules\Suppliers\Models\Supplier;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A supplier, in the list and on its page. Needs `last_activity_on` (Supplier::withLastActivity()). The balance is what
 * the shop owes, shown with `suppliers.view` (not a cost).
 *
 * @property-read Supplier $resource
 */
final class SupplierResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $supplier = $this->resource;

        return [
            'id' => $supplier->id,
            'code' => $supplier->code,
            'name' => $supplier->name,
            'mobile' => $supplier->mobile,
            'mobile_verified' => $supplier->mobile_verified,
            'phone_alt' => $supplier->phone_alt,
            'address' => $supplier->address,
            'tax_id' => $supplier->tax_id,
            'notes' => $supplier->notes,
            'balance' => $supplier->balance,
            'opening_balance_set' => $supplier->opening_balance_set,
            'archived_at' => $supplier->archived_at?->toIso8601String(),
            'last_activity_on' => $supplier->last_activity_on?->toDateString(),
        ];
    }
}
