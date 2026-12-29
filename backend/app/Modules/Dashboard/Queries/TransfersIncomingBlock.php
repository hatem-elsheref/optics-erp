<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Queries;

use App\Modules\Stock\Enums\TransferStatus;
use App\Modules\Stock\Models\StockTransfer;
use App\Shared\Branching\CurrentBranch;

/**
 * Transfers still on their way (`sent`) to each branch the viewer may work in: what someone there has to receive.
 * One grouped read on the `to_branch_id, status` index.
 */
final class TransfersIncomingBlock
{
    public function __construct(private readonly CurrentBranch $currentBranch) {}

    /**
     * @param  list<string>  $branchIds  the branches the viewer may work in
     * @return array{transfers_incoming_by_branch: object, transfers_incoming?: int}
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
        $blocks = ['transfers_incoming_by_branch' => (object) $byBranch];

        // Of the current branch, so there is none without one; a branch the header may name is an allowed one.
        if ($this->currentBranch->has()) {
            $blocks['transfers_incoming'] = $byBranch[$this->currentBranch->id()] ?? 0;
        }

        return $blocks;
    }
}
