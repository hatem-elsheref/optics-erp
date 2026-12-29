<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Queries;

use App\Modules\Suppliers\Data\AccountDocumentFilters;
use App\Modules\Suppliers\Models\SupplierPayment;
use App\Shared\Database\Like;
use App\Shared\Database\Sort;
use App\Shared\Http\PageList;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

/** Supplier payments of every branch (a supplier's account is the shop's, spec §15.1); newest `paid_on` first. */
final class ListPayments
{
    /** @return LengthAwarePaginator<int, SupplierPayment> */
    public function handle(AccountDocumentFilters $filters, int $perPage = PageList::DEFAULT_SIZE): LengthAwarePaginator
    {
        $query = SupplierPayment::query()->acrossBranches()
            ->with(['supplier:id,code,name', 'branch:id,name,code'])
            ->withSum('allocations as allocated', 'amount')
            ->when($filters->supplierId, fn (Builder $q, string $id) => $q->where('supplier_id', $id))
            ->when($filters->status, fn (Builder $q, string $status) => $q->where('status', $status))
            ->when($filters->from, fn (Builder $q, $from) => $q->where('paid_on', '>=', $from->toDateString()))
            ->when($filters->to, fn (Builder $q, $to) => $q->where('paid_on', '<=', $to->toDateString()))
            ->when($filters->search, fn (Builder $q, string $search) => $q->where(fn (Builder $q) => $q
                ->where('number', 'like', Like::contains($search))
                ->orWhere('reference', 'like', Like::contains($search))
                ->orWhere('cheque_no', 'like', Like::contains($search))));

        $sort = Sort::parse($filters->sort);
        $query->orderBy($sort->column, $sort->direction);

        if ($sort->column !== 'created_at') {
            $query->orderBy('created_at', $sort->direction);
        }

        return $query->orderBy('id', $sort->direction)->paginate($perPage);
    }
}
