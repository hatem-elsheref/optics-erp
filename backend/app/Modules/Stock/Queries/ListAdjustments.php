<?php

declare(strict_types=1);

namespace App\Modules\Stock\Queries;

use App\Modules\Stock\Models\StockAdjustment;
use App\Shared\Http\PageList;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

/** The current branch's adjustments, newest first. */
final class ListAdjustments
{
    /** @return LengthAwarePaginator<int, StockAdjustment> */
    public function handle(int $perPage = PageList::DEFAULT_SIZE): LengthAwarePaginator
    {
        return StockAdjustment::query()
            ->with('user:id,name')
            ->withCount('lines')
            ->orderByDesc('created_at')->orderByDesc('id')
            ->paginate($perPage);
    }
}
