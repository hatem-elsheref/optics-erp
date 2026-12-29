<?php

declare(strict_types=1);

namespace App\Modules\Stock\Resources;

use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Catalog\Support\VariantLabel;
use App\Modules\Stock\Enums\StockStatus;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A row of the branch's stock list. Needs what BranchStock selects and loads.
 *
 * @property-read ProductVariant $resource
 */
final class StockLevelResource extends JsonResource
{
    use CostFields;

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $variant = $this->resource;
        $product = $variant->product;
        $quantity = (int) $variant->getAttribute('quantity');
        $average = (string) $variant->getAttribute('avg_cost');
        $reorderPoint = $variant->getAttribute('effective_reorder_point');
        $reorderPoint = $reorderPoint === null ? null : (int) $reorderPoint;
        $own = $variant->getAttribute('branch_reorder_point');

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
            'quantity' => $quantity,
            // Sent here and not yet received: not part of `quantity` (spec §17.3).
            'in_transit' => (int) $variant->getAttribute('in_transit'),
            'reorder_point' => $reorderPoint,
            // The branch's own, which the one above falls back from: what editing it starts from.
            'branch_reorder_point' => $own === null ? null : (int) $own,
            'location' => $variant->getAttribute('location'),
            'status' => StockStatus::of($quantity, $reorderPoint, (bool) $variant->getAttribute('is_archived'))->value,
            ...$this->costs($request, ['avg_cost' => $average, 'value' => self::value($quantity, $average)]),
        ];
    }
}
