<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Queries;

use App\Modules\Suppliers\Enums\ReceiptStatus;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Modules\Suppliers\Models\Supplier;
use App\Shared\Http\PageList;
use Brick\Math\BigDecimal;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

/**
 * A supplier's posted receipts with something left to pay (total − paid − returned), every branch (spec §15.1, §16.3),
 * oldest first: the order payments are allocated in.
 */
final class OutstandingReceipts
{
    /** @return LengthAwarePaginator<int, GoodsReceipt> */
    public function handle(Supplier $supplier, int $perPage = PageList::DEFAULT_SIZE): LengthAwarePaginator
    {
        return $this->query($supplier)
            ->with(['supplier:id,code,name', 'branch:id,name,code'])->withCount('lines')
            ->orderBy('received_on')->orderBy('number')->orderBy('id')
            ->paginate($perPage);
    }

    /** All that is left on them, 2 places. */
    public function left(Supplier $supplier): string
    {
        $sum = $this->query($supplier)->selectRaw('coalesce(sum(total - paid - returned), 0) as s')->value('s');

        return (string) BigDecimal::of((string) $sum)->toScale(2);
    }

    /** @return Builder<GoodsReceipt> */
    private function query(Supplier $supplier): Builder
    {
        return GoodsReceipt::query()->acrossBranches()
            ->where('supplier_id', $supplier->id)
            ->where('status', ReceiptStatus::Posted->value)
            ->whereRaw('paid + returned < total');
    }
}
