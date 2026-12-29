<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Queries;

use App\Modules\Auth\Models\User;
use App\Modules\Stock\Queries\BranchStock;
use App\Shared\Branching\CurrentBranch;

/** How many rows are low in each branch the viewer may work in. */
final class LowStockBlock
{
    public function __construct(
        private readonly BranchStock $branchStock,
        private readonly CurrentBranch $currentBranch,
    ) {}

    /** @return array{low_stock_by_branch: object, low_stock?: int} */
    public function handle(User $viewer): array
    {
        $byBranch = $this->branchStock->lowCountByBranch($viewer->allowedBranchIds());
        // An object in JSON even with no branch at all.
        $blocks = ['low_stock_by_branch' => (object) $byBranch];

        // Of the current branch, so there is none without one; a branch the header may name is an allowed one.
        if ($this->currentBranch->has()) {
            $blocks['low_stock'] = $byBranch[$this->currentBranch->id()] ?? 0;
        }

        return $blocks;
    }
}
