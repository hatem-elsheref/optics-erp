<?php

declare(strict_types=1);

namespace App\Modules\Stock\Queries;

use App\Modules\Stock\Enums\TransferStatus;
use App\Modules\Stock\Models\StockTransfer;

/**
 * How many of each variant are on their way to a branch: on transfers sent to it and not yet received or cancelled.
 * One grouped read, driven by the branch's incoming transfers (`to_branch_id, status` index).
 */
final class StockInTransit
{
    /**
     * @param  list<string>  $variantIds
     * @return array<string, int> variant id => quantity, only those with some on the way
     */
    public function toBranch(string $branchId, array $variantIds): array
    {
        if ($variantIds === []) {
            return [];
        }

        return StockTransfer::query()
            ->join('stock_transfer_lines as tl', 'tl.stock_transfer_id', '=', 'stock_transfers.id')
            ->where('stock_transfers.to_branch_id', $branchId)
            ->where('stock_transfers.status', TransferStatus::Sent->value)
            ->whereIn('tl.variant_id', $variantIds)
            ->groupBy('tl.variant_id')
            ->selectRaw('tl.variant_id, sum(tl.quantity) as quantity')
            ->toBase()
            ->pluck('quantity', 'variant_id')
            ->map(fn (mixed $quantity): int => (int) $quantity)
            ->all();
    }
}
