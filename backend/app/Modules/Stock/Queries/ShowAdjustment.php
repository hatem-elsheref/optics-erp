<?php

declare(strict_types=1);

namespace App\Modules\Stock\Queries;

use App\Modules\Auth\Models\User;
use App\Modules\Stock\Models\StockAdjustment;

/**
 * One adjustment with its lines, from any branch the viewer may work in (a movement of another of their branches links
 * to it); 404 for any other.
 */
final class ShowAdjustment
{
    public function handle(string $id, User $viewer): StockAdjustment
    {
        return StockAdjustment::query()->acrossBranches()
            ->whereIn('branch_id', $viewer->allowedBranchIds())
            ->with(['user:id,name', 'branch', 'lines.variant.product'])
            ->findOrFail($id);
    }
}
