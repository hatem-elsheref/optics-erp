<?php

declare(strict_types=1);

namespace App\Modules\Stock\Queries;

use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Stock\Models\StockLevel;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

/**
 * What the stock of each branch the viewer may work in is worth at average cost. The totals add up the rows as shown,
 * each rounded to two places.
 */
final class StockValuation
{
    /**
     * @return array{branches: list<array{branch: array{id: string, name: string, code: string}, quantity: int, value: string}>,
     *     totals: array{quantity: int, value: string}}
     */
    public function handle(User $viewer): array
    {
        $branchIds = $viewer->allowedBranchIds();
        $sums = StockLevel::query()->acrossBranches()
            ->whereIn('branch_id', $branchIds)
            ->groupBy('branch_id')
            ->selectRaw('branch_id, sum(quantity) as total_quantity, sum(quantity * avg_cost) as total_value')
            ->toBase()
            ->get()
            ->keyBy('branch_id');

        $rows = [];
        $quantity = 0;
        $value = BigDecimal::zero()->toScale(2);

        foreach (Branch::query()->whereKey($branchIds)->orderBy('code')->get() as $branch) {
            $sum = $sums->get($branch->id);
            $held = (int) ($sum->total_quantity ?? 0);
            $worth = BigDecimal::of((string) ($sum->total_value ?? '0'))->toScale(2, RoundingMode::HalfUp);
            $quantity += $held;
            $value = $value->plus($worth);
            $rows[] = [
                'branch' => ['id' => $branch->id, 'name' => $branch->name, 'code' => $branch->code],
                'quantity' => $held,
                'value' => (string) $worth,
            ];
        }

        return ['branches' => $rows, 'totals' => ['quantity' => $quantity, 'value' => (string) $value]];
    }
}
