<?php

declare(strict_types=1);

namespace App\Modules\Stock\Queries;

use App\Modules\Auth\Models\User;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Stock\Models\StockAdjustment;
use App\Modules\Stock\Models\StockMovement;
use App\Modules\Stock\Models\StockTransfer;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Modules\Suppliers\Models\SupplierReturn;
use App\Shared\Http\ApiError;
use App\Shared\Http\PageList;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Model;

/**
 * A variant's movements in one branch the viewer may work in (else 403 `branch_forbidden`), newest first. Each row's
 * `source` relation is the document that made it, read once per type of document.
 */
final class VariantMovements
{
    /** @return LengthAwarePaginator<int, StockMovement> */
    public function handle(
        ProductVariant $variant,
        string $branchId,
        User $viewer,
        int $perPage = PageList::DEFAULT_SIZE,
    ): LengthAwarePaginator {
        if (! $viewer->canReachBranch($branchId)) {
            ApiError::make('branch_id', 'branch_forbidden', status: 403);
        }

        $page = StockMovement::query()->acrossBranches()
            ->where('branch_id', $branchId)
            ->where('variant_id', $variant->id)
            ->with('user:id,name')
            ->orderByDesc('occurred_at')->orderByDesc('id')
            ->paginate($perPage);

        $this->loadSources($page->items(), $branchId);

        return $page;
    }

    /** @param  array<int, StockMovement>  $movements */
    private function loadSources(array $movements, string $branchId): void
    {
        $sources = [];

        foreach (collect($movements)->groupBy('source_type') as $type => $ofType) {
            $ids = $ofType->pluck('source_id')->unique()->values()->all();

            // Each new kind of document that moves stock adds its arm here.
            $sources[$type] = match ($type) {
                'stock_adjustment' => StockAdjustment::query()->acrossBranches()
                    ->where('branch_id', $branchId)->whereKey($ids)->get()->keyBy('id'),
                'goods_receipt' => GoodsReceipt::query()->acrossBranches()
                    ->where('branch_id', $branchId)->whereKey($ids)->get(['id', 'number', 'received_on'])->keyBy('id'),
                'supplier_return' => SupplierReturn::query()->acrossBranches()
                    ->where('branch_id', $branchId)->whereKey($ids)->get(['id', 'number', 'returned_on'])->keyBy('id'),
                // Either side's movements name it: it went out of one branch and into (or back to) the other.
                'stock_transfer' => StockTransfer::query()->touching($branchId)->whereKey($ids)
                    ->get(['id', 'number', 'sent_at'])->keyBy('id'),
                default => collect(),
            };
        }

        foreach ($movements as $movement) {
            /** @var Model|null $source */
            $source = $sources[$movement->source_type]->get($movement->source_id);
            $movement->setRelation('source', $source);
        }
    }
}
