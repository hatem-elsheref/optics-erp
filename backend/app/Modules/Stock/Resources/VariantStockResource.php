<?php

declare(strict_types=1);

namespace App\Modules\Stock\Resources;

use App\Modules\Branches\Models\Branch;
use App\Modules\Stock\Enums\StockStatus;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One branch's holding of a variant, with its shelf there (null without one).
 *
 * @property-read array{
 *     branch: Branch, quantity: int, avg_cost: string, reorder_point: int|null, location: string|null, archived: bool
 * } $resource
 */
final class VariantStockResource extends JsonResource
{
    use CostFields;

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        ['branch' => $branch, 'quantity' => $quantity, 'avg_cost' => $average] = $this->resource;
        $reorderPoint = $this->resource['reorder_point'];

        return [
            'branch' => ['id' => $branch->id, 'name' => $branch->name, 'code' => $branch->code],
            'quantity' => $quantity,
            'reorder_point' => $reorderPoint,
            'location' => $this->resource['location'],
            'status' => StockStatus::of($quantity, $reorderPoint, $this->resource['archived'])->value,
            ...$this->costs($request, ['avg_cost' => $average, 'value' => self::value($quantity, $average)]),
        ];
    }
}
