<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Queries;

use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Stock\Enums\StockStatus;
use App\Shared\Branching\CurrentBranch;
use Illuminate\Support\Facades\DB;

/**
 * A product with what its page shows: the brand and every variant, archived ones too, oldest first. With a current
 * branch each variant also gets what that branch holds of it (`quantity_here`, `stock_status`) and its shelf there
 * (`location_here`, null without one).
 */
final class ShowProduct
{
    public function __construct(private readonly CurrentBranch $branch) {}

    public function handle(Product $product): Product
    {
        $product->load(['brand:id,name', 'variants' => fn ($query) => $query->orderBy('created_at')->orderBy('id')]);

        // A variant's label and price come from its product.
        foreach ($product->variants as $variant) {
            $variant->setRelation('product', $product);
        }

        if ($this->branch->has()) {
            $this->stock($product);
        }

        return $product;
    }

    /** As the stock list counts it: the reorder point is the branch's, else the variant's, else the product's. */
    private function stock(Product $product): void
    {
        $levels = DB::table('stock_levels')
            ->where('branch_id', $this->branch->id())
            ->whereIn('variant_id', $product->variants->modelKeys())
            ->get(['variant_id', 'quantity', 'reorder_point', 'location'])
            ->keyBy('variant_id');

        /** @var ProductVariant $variant */
        foreach ($product->variants as $variant) {
            $level = $levels->get($variant->id);
            $quantity = (int) ($level->quantity ?? 0);
            $reorderPoint = $level->reorder_point ?? $variant->effectiveReorderPoint();
            $archived = $variant->archived_at !== null || $product->archived_at !== null;

            $variant->setAttribute('quantity_here', $quantity);
            $variant->setAttribute('location_here', $level->location ?? null);
            $variant->setAttribute('stock_status', StockStatus::of(
                $quantity,
                $reorderPoint === null ? null : (int) $reorderPoint,
                $archived,
            )->value);
        }
    }
}
