<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Queries;

use App\Modules\Suppliers\Models\GoodsReceipt;

/**
 * One receipt with its lines, from any branch: a supplier's account is the shop's (spec §15.1), so whoever may read it
 * opens any receipt on it. Writes still find receipts in the current branch only.
 */
final class ShowReceipt
{
    public function handle(string $id): GoodsReceipt
    {
        return GoodsReceipt::query()->acrossBranches()
            ->with(['supplier:id,code,name', 'branch:id,name,code', 'user:id,name', 'poster:id,name', 'voider:id,name'])
            ->with('lines.variant.product')
            ->findOrFail($id);
    }
}
