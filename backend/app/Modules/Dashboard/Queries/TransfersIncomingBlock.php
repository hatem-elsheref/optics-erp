<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Queries;

use App\Modules\Stock\Enums\TransferStatus;
use App\Modules\Stock\Models\StockTransfer;

/**
 * Transfers still on their way (`sent`) to each branch the viewer may work in: what someone there has to receive.
 * One grouped read on the `to_branch_id, status` index. The SPA picks the active branch's count from it.
 */
final class TransfersIncomingBlock
{
    /**
     * @param  list<string>  $branchIds  the branches the viewer may work in
     * @return array{transfers_incoming_by_branch: object}
     */
    public function handle(array $branchIds): array
    {
        $counts = $branchIds === [] ? [] : StockTransfer::query()
            ->whereIn('to_branch_id', $branchIds)
            ->where('status', TransferStatus::Sent->value)
            ->groupBy('to_branch_id')
            ->selectRaw('to_branch_id, count(*) as aggregate')
            ->toBase()
            ->pluck('aggregate', 'to_branch_id')
            ->all();

        $byBranch = [];

        foreach ($branchIds as $id) {
            $byBranch[$id] = (int) ($counts[$id] ?? 0);
        }

        // An object in JSON even with no branch at all.
        return ['transfers_incoming_by_branch' => (object) $byBranch];
    }
}
