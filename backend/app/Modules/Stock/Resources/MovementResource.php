<?php

declare(strict_types=1);

namespace App\Modules\Stock\Resources;

use App\Modules\Stock\Models\StockAdjustment;
use App\Modules\Stock\Models\StockMovement;
use App\Modules\Stock\Models\StockTransfer;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Modules\Suppliers\Models\SupplierReturn;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One movement. Needs the `user` and `source` relations (VariantMovements). `source.date` is the document's own date,
 * `occurred_at` when it was saved.
 *
 * @property-read StockMovement $resource
 */
final class MovementResource extends JsonResource
{
    use CostFields;

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $movement = $this->resource;
        $source = $movement->getRelation('source');
        [$number, $date] = match (true) {
            $source instanceof StockAdjustment => [$source->number, $source->adjusted_on->toDateString()],
            $source instanceof GoodsReceipt => [$source->number, $source->received_on->toDateString()],
            $source instanceof SupplierReturn => [$source->number, $source->returned_on->toDateString()],
            // A transfer's own date is the day it was sent, in Cairo.
            $source instanceof StockTransfer => [$source->number, $source->sent_at->setTimezone('Africa/Cairo')->toDateString()],
            default => [null, null],
        };

        return [
            'id' => $movement->id,
            'type' => $movement->type->value,
            'quantity' => $movement->quantity,
            'quantity_after' => $movement->quantity_after,
            'occurred_at' => $movement->occurred_at->toIso8601String(),
            'user' => $movement->user === null ? null : ['id' => $movement->user->id, 'name' => $movement->user->name],
            'source' => [
                'type' => $movement->source_type,
                'id' => $movement->source_id,
                'number' => $number,
                'date' => $date,
            ],
            'note' => $movement->note,
            ...$this->costs($request, ['unit_cost' => $movement->unit_cost, 'avg_cost_after' => $movement->avg_cost_after]),
        ];
    }
}
