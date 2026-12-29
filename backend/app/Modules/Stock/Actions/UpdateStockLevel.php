<?php

declare(strict_types=1);

namespace App\Modules\Stock\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Stock\Data\LevelData;
use App\Modules\Stock\Models\StockLevel;
use App\Modules\Stock\VariantNotStockable;
use App\Shared\Branching\CurrentBranch;
use Illuminate\Support\Facades\DB;
use LogicException;

/**
 * Sets where a variant sits in the current branch and the branch's own reorder point. Only the fields sent
 * change, and a variant the branch has never held gets its level at 0. The quantity, the average cost and the movements
 * are MoveStock's and are not touched. A variant that holds no stock has no shelf (`product_ordered_no_stock`).
 */
final class UpdateStockLevel
{
    public function __construct(
        private readonly CurrentBranch $branch,
        private readonly RecordAudit $audit,
    ) {}

    /**
     * @param  string  $branchId  the current branch
     * @return array{location: string|null, reorder_point: int|null} what the level holds now
     */
    public function handle(string $branchId, string $variantId, LevelData $data): array
    {
        if ($branchId !== $this->branch->id()) {
            throw new LogicException('UpdateStockLevel writes the current branch only.');
        }

        $sent = $data->sent();

        return DB::transaction(function () use ($branchId, $variantId, $sent): array {
            $variant = ProductVariant::query()->findOrFail($variantId);
            // Shared and before the level, the order MoveStock takes them in.
            $product = Product::query()->whereKey($variant->product_id)->sharedLock()->firstOrFail();

            if (! $product->isStocked()) {
                throw new VariantNotStockable($variantId, 'product_ordered_no_stock');
            }

            if ($sent === []) {
                $level = StockLevel::query()->where('variant_id', $variantId)->first();

                return ['location' => $level?->location, 'reorder_point' => $level?->reorder_point];
            }

            // As MoveStock makes it: an upsert that leaves an existing row's numbers as they are, then a locking read,
            // so that a first movement of the same variant cannot collide with this.
            DB::table('stock_levels')->upsert(
                [['branch_id' => $branchId, 'variant_id' => $variantId]],
                ['branch_id', 'variant_id'],
                ['quantity' => DB::raw('stock_levels.quantity')],
            );
            $level = StockLevel::query()->where('variant_id', $variantId)->lockForUpdate()->firstOrFail();

            $level->fill($sent);
            $changed = array_keys($level->getDirty());

            if ($changed !== []) {
                $before = array_intersect_key($level->getRawOriginal(), array_flip($changed));
                $level->save();

                $this->audit->handle(new AuditEntry(
                    event: 'stock.level_updated',
                    subject: $variant,
                    subjectLabel: $variant->sku,
                    data: ['variant' => $variant->sku, 'before' => $before, 'after' => $level->only($changed)],
                ));
            }

            return ['location' => $level->location, 'reorder_point' => $level->reorder_point];
        }, attempts: 3);
    }
}
