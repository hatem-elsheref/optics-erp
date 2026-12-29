<?php

declare(strict_types=1);

namespace App\Modules\Stock\Queries;

use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Stock\Models\StockLevel;

/** One variant in every branch the viewer may work in (all with `branches.all`), those holding none included. */
final class VariantStock
{
    /**
     * One row per branch, by branch code.
     *
     * @return list<array{
     *     branch: Branch, quantity: int, avg_cost: string, reorder_point: int|null, location: string|null, archived: bool
     * }>
     */
    public function handle(ProductVariant $variant, User $viewer): array
    {
        $branchIds = $viewer->allowedBranchIds();
        $levels = StockLevel::query()->acrossBranches()
            ->where('variant_id', $variant->id)
            ->whereIn('branch_id', $branchIds)
            ->get()
            ->keyBy('branch_id');
        $variant->loadMissing('product');
        $archived = $variant->archived_at !== null || $variant->product->archived_at !== null;

        return array_values(Branch::query()->whereKey($branchIds)->orderBy('code')->get()
            ->map(function (Branch $branch) use ($levels, $variant, $archived): array {
                $level = $levels->get($branch->id);

                return [
                    'branch' => $branch,
                    'quantity' => $level === null ? 0 : $level->quantity,
                    'avg_cost' => $level === null ? '0.0000' : $level->avg_cost,
                    'reorder_point' => $level->reorder_point ?? $variant->effectiveReorderPoint(),
                    'location' => $level?->location,
                    'archived' => $archived,
                ];
            })->all());
    }
}
