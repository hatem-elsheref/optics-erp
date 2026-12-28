<?php

declare(strict_types=1);

namespace App\Modules\Stock\Resources;

use App\Modules\Stock\Models\StockAdjustment;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A row of the adjustments list. Needs the `user` relation and `lines_count`.
 *
 * @property-read StockAdjustment $resource
 */
final class AdjustmentListResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $adjustment = $this->resource;

        return [
            'id' => $adjustment->id,
            'number' => $adjustment->number,
            'reason' => $adjustment->reason->value,
            'adjusted_on' => $adjustment->adjusted_on->toDateString(),
            'note' => $adjustment->note,
            'user' => ['id' => $adjustment->user->id, 'name' => $adjustment->user->name],
            'lines_count' => (int) $adjustment->getAttribute('lines_count'),
            'created_at' => $adjustment->created_at->toIso8601String(),
        ];
    }
}
