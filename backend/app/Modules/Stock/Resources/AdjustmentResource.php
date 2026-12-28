<?php

declare(strict_types=1);

namespace App\Modules\Stock\Resources;

use App\Modules\Catalog\Support\VariantLabel;
use App\Modules\Stock\Models\StockAdjustment;
use App\Modules\Stock\Models\StockAdjustmentLine;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An adjustment with its lines, in the order entered. Needs what ShowAdjustment loads.
 *
 * @property-read StockAdjustment $resource
 */
final class AdjustmentResource extends JsonResource
{
    use CostFields;

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $adjustment = $this->resource;
        $branch = $adjustment->branch;

        return [
            'id' => $adjustment->id,
            'number' => $adjustment->number,
            'reason' => $adjustment->reason->value,
            'adjusted_on' => $adjustment->adjusted_on->toDateString(),
            'note' => $adjustment->note,
            'user' => ['id' => $adjustment->user->id, 'name' => $adjustment->user->name],
            'branch' => ['id' => $branch->id, 'name' => $branch->name, 'code' => $branch->code],
            'lines' => $adjustment->lines->map(fn (StockAdjustmentLine $line): array => [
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
            'created_at' => $adjustment->created_at->toIso8601String(),
        ];
    }
}
