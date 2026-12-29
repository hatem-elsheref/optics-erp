<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Resources;

use App\Modules\Auth\Models\User;
use App\Modules\Catalog\Support\VariantLabel;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Modules\Suppliers\Models\GoodsReceiptLine;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A receipt with its lines, in the order entered. Needs what ShowReceipt loads. The header's amounts are money owed
 * (shown with `suppliers.view`); the lines' costs are left out, not sent as null, without `purchases.manage` or
 * `costs.view`.
 *
 * @property-read GoodsReceipt $resource
 */
final class ReceiptResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $receipt = $this->resource;
        $costs = $request->user()?->can('viewCosts', GoodsReceipt::class) === true;

        return [
            'id' => $receipt->id,
            'number' => $receipt->number,
            'status' => $receipt->status->value,
            'payment_status' => $receipt->paymentStatus()?->value,
            'supplier' => ['id' => $receipt->supplier->id, 'code' => $receipt->supplier->code, 'name' => $receipt->supplier->name],
            'branch' => ['id' => $receipt->branch->id, 'name' => $receipt->branch->name, 'code' => $receipt->branch->code],
            'supplier_invoice_no' => $receipt->supplier_invoice_no,
            'supplier_invoice_date' => $receipt->supplier_invoice_date?->toDateString(),
            'received_on' => $receipt->received_on->toDateString(),
            'subtotal' => $receipt->subtotal,
            'discount' => $receipt->discount,
            'tax' => $receipt->tax,
            'total' => $receipt->total,
            'paid' => $receipt->paid,
            'returned' => $receipt->returned,
            'left' => $receipt->left(),
            'note' => $receipt->note,
            'user' => self::person($receipt->user),
            'posted_by' => self::person($receipt->poster),
            'posted_at' => $receipt->posted_at?->toIso8601String(),
            'voided_by' => self::person($receipt->voider),
            'voided_at' => $receipt->voided_at?->toIso8601String(),
            'void_reason' => $receipt->void_reason,
            'lines' => $receipt->lines->map(fn (GoodsReceiptLine $line): array => [
                'id' => $line->id,
                'variant' => [
                    'id' => $line->variant->id,
                    'sku' => $line->variant->sku,
                    'barcode' => $line->variant->barcode,
                    'label' => VariantLabel::for($line->variant->product->kind, $line->variant),
                    'archived_at' => $line->variant->archived_at?->toIso8601String(),
                ],
                'product' => [
                    'id' => $line->variant->product->id,
                    'code' => $line->variant->product->code,
                    'name' => $line->variant->product->name,
                    'kind' => $line->variant->product->kind->value,
                ],
                'quantity' => $line->quantity,
                ...($costs ? [
                    'unit_cost' => $line->unit_cost,
                    'line_total' => $line->line_total,
                    'net_unit_cost' => $line->net_unit_cost,
                    'net_odd_unit_cost' => $line->net_odd_unit_cost,
                ] : []),
            ])->values()->all(),
            'created_at' => $receipt->created_at->toIso8601String(),
            'updated_at' => $receipt->updated_at->toIso8601String(),
        ];
    }

    /** @return array{id: string, name: string}|null */
    private static function person(?User $user): ?array
    {
        return $user === null ? null : ['id' => $user->id, 'name' => $user->name];
    }
}
