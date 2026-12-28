<?php

declare(strict_types=1);

namespace App\Modules\Stock\Resources;

use App\Modules\Catalog\Support\VariantLabel;
use App\Modules\Stock\Enums\StockStatus;
use App\Modules\Stock\Models\StockLevel;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A row of the branch's stock list. Needs what BranchStock selects and loads.
 *
 * @property-read StockLevel $resource
 */
final class StockLevelResource extends JsonResource
{
    use CostFields;

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $level = $this->resource;
        $variant = $level->variant;
        $product = $variant->product;
        $reorderPoint = $level->getAttribute('effective_reorder_point');
        $reorderPoint = $reorderPoint === null ? null : (int) $reorderPoint;

        return [
            'variant' => [
                'id' => $variant->id,
                'sku' => $variant->sku,
                'barcode' => $variant->barcode,
                'label' => VariantLabel::for($product->kind, $variant),
            ],
            'product' => [
                'id' => $product->id,
                'code' => $product->code,
                'name' => $product->name,
                'kind' => $product->kind->value,
                'brand' => $product->brand === null ? null : ['id' => $product->brand->id, 'name' => $product->brand->name],
            ],
            'quantity' => $level->quantity,
            'reorder_point' => $reorderPoint,
            'status' => StockStatus::of($level->quantity, $reorderPoint, (bool) $level->getAttribute('is_archived'))->value,
            ...$this->costs($request, ['avg_cost' => $level->avg_cost, 'value' => self::value($level->quantity, $level->avg_cost)]),
        ];
    }
}
