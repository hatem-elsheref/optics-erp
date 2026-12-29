<?php

declare(strict_types=1);

namespace App\Modules\Stock\Queries;

use App\Modules\Stock\Enums\TransferStatus;
use App\Modules\Stock\Models\StockTransfer;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Http\PageList;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

/** The current branch's transfers, newest first: what it sent (`out`), what was sent to it (`in`), or both. */
final class ListTransfers
{
    public function __construct(private readonly CurrentBranch $branch) {}

    /** @return LengthAwarePaginator<int, StockTransfer> */
    public function handle(?string $direction, ?TransferStatus $status, int $perPage = PageList::DEFAULT_SIZE): LengthAwarePaginator
    {
        $branchId = $this->branch->id();
        $query = match ($direction) {
            'out' => StockTransfer::query()->where('from_branch_id', $branchId),
            'in' => StockTransfer::query()->where('to_branch_id', $branchId),
            default => StockTransfer::query()->touching($branchId),
        };

        return $query
            ->when($status, fn ($q, TransferStatus $s) => $q->where('status', $s->value))
            ->with(['fromBranch:id,name,code', 'toBranch:id,name,code', 'sender:id,name'])
            ->withCount('lines')
            ->withSum('lines', 'quantity')
            ->orderByDesc('created_at')->orderByDesc('id')
            ->paginate($perPage);
    }
}
