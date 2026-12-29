<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Resources;

use App\Modules\Suppliers\Models\GoodsReceipt;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A row of the receipts list. Needs `supplier`, `branch` and `lines_count`. Amounts are money owed (no line costs).
 *
 * @property-read GoodsReceipt $resource
 */
final class ReceiptListResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $receipt = $this->resource;

        return [
            'id' => $receipt->id,
            'number' => $receipt->number,
            'status' => $receipt->status->value,
            'payment_status' => $receipt->paymentStatus()?->value,
            'supplier' => ['id' => $receipt->supplier->id, 'code' => $receipt->supplier->code, 'name' => $receipt->supplier->name],
            'branch' => ['id' => $receipt->branch->id, 'name' => $receipt->branch->name, 'code' => $receipt->branch->code],
            'supplier_invoice_no' => $receipt->supplier_invoice_no,
            'received_on' => $receipt->received_on->toDateString(),
            'total' => $receipt->total,
            'paid' => $receipt->paid,
            'returned' => $receipt->returned,
            'left' => $receipt->left(),
            'lines_count' => (int) $receipt->getAttribute('lines_count'),
            'posted_at' => $receipt->posted_at?->toIso8601String(),
            'created_at' => $receipt->created_at->toIso8601String(),
        ];
    }
}
