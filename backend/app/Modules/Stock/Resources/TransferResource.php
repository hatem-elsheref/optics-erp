<?php

declare(strict_types=1);

namespace App\Modules\Stock\Resources;

use App\Modules\Catalog\Support\VariantLabel;
use App\Modules\Stock\Models\StockTransfer;
use App\Modules\Stock\Models\StockTransferLine;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A transfer with its lines, in the order sent. Needs what ShowTransfer loads. `value` (what the goods were worth when
 * sent, 2 places) and each line's `unit_cost` only with `costs.view`.
 *
 * @property-read StockTransfer $resource
 */
final class TransferResource extends JsonResource
{
    use CostFields;

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $transfer = $this->resource;
        $value = BigDecimal::zero();

        foreach ($transfer->lines as $line) {
            $value = $value->plus(BigDecimal::of($line->unit_cost)->multipliedBy($line->quantity));
        }

        return [
            ...TransferListResource::header($transfer),
            'received_by' => TransferListResource::person($transfer->receiver),
            'cancelled_by' => TransferListResource::person($transfer->canceller),
            ...$this->costs($request, ['value' => (string) $value->toScale(2, RoundingMode::HalfUp)]),
            'lines' => $transfer->lines->map(fn (StockTransferLine $line): array => [
                'id' => $line->id,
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
                ...$this->costs($request, ['unit_cost' => $line->unit_cost]),
            ])->values()->all(),
            'created_at' => $transfer->created_at->toIso8601String(),
        ];
    }
}
