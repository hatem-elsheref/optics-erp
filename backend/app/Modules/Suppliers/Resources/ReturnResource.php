<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Resources;

use App\Modules\Catalog\Support\VariantLabel;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Modules\Suppliers\Models\SupplierReturn;
use App\Modules\Suppliers\Models\SupplierReturnLine;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A supplier return. `total` and `tax` are money owed (`suppliers.view`); the stock `value` and the lines' costs are
 * left out, not sent as null, without `purchases.manage` or `costs.view`. Lines only when loaded (ShowReturn), else
 * `lines_count` (ListReturns).
 *
 * @property-read SupplierReturn $resource
 */
final class ReturnResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $return = $this->resource;
        $costs = $request->user()?->can('viewCosts', GoodsReceipt::class) === true;

        return [
            'id' => $return->id,
            'number' => $return->number,
            'supplier' => ['id' => $return->supplier->id, 'code' => $return->supplier->code, 'name' => $return->supplier->name],
            'branch' => ['id' => $return->branch->id, 'name' => $return->branch->name, 'code' => $return->branch->code],
            'goods_receipt' => $return->receipt === null ? null : ['id' => $return->receipt->id, 'number' => $return->receipt->number],
            'returned_on' => $return->returned_on->toDateString(),
            'reason' => $return->reason,
            ...($costs ? ['value' => $return->value] : []),
            'tax' => $return->tax,
            'total' => $return->total,
            'created_at' => $return->created_at->toIso8601String(),
            ...($return->relationLoaded('lines') ? [
                'user' => $return->user === null ? null : ['id' => $return->user->id, 'name' => $return->user->name],
                'lines' => $return->lines->map(fn (SupplierReturnLine $line): array => [
                    'id' => $line->id,
                    'goods_receipt_line_id' => $line->goods_receipt_line_id,
                    'variant' => [
                        'id' => $line->variant->id,
                        'sku' => $line->variant->sku,
                        'barcode' => $line->variant->barcode,
                        'label' => VariantLabel::for($line->variant->product->kind, $line->variant),
                    ],
                    'product' => [
                        'id' => $line->variant->product->id,
                        'code' => $line->variant->product->code,
                        'name' => $line->variant->product->name,
                        'kind' => $line->variant->product->kind->value,
                    ],
                    'quantity' => $line->quantity,
                    ...($costs ? ['unit_cost' => $line->unit_cost, 'odd_unit_cost' => $line->odd_unit_cost, 'value' => $line->value] : []),
                ])->values()->all(),
            ] : ['lines_count' => (int) $return->getAttribute('lines_count')]),
        ];
    }
}
