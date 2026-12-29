<?php

declare(strict_types=1);

namespace App\Modules\Stock\Queries;

/** For the dashboard: how many variants run low in each of several branches, as `GET /api/stock?status=low` counts them. */
final class LowStockCounts
{
    /**
     * In one read; every branch asked for is there.
     *
     * @param  list<string>  $branchIds
     * @return array<string, int>
     */
    public function handle(array $branchIds): array
    {
        // Raw joins across the branches asked for: the caller says which the reader may see.
        $counts = StockRows::fromLevels()
            ->whereIn('l.branch_id', $branchIds)
            ->whereRaw(StockRows::LOW)
            ->groupBy('l.branch_id')
            ->selectRaw('l.branch_id, count(*) as total')
            ->toBase()
            ->pluck('total', 'branch_id');

        $result = [];

        foreach ($branchIds as $id) {
            $result[$id] = (int) ($counts[$id] ?? 0);
        }

        return $result;
    }
}
