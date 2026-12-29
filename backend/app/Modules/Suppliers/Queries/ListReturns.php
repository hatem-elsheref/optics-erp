<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Queries;

use App\Modules\Suppliers\Data\AccountDocumentFilters;
use App\Modules\Suppliers\Models\SupplierReturn;
use App\Shared\Database\Like;
use App\Shared\Database\Sort;
use App\Shared\Http\PageList;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Supplier returns of every branch (spec §15.1); newest `returned_on` first. */
final class ListReturns
{
    /** @return LengthAwarePaginator<int, SupplierReturn> */
    public function handle(AccountDocumentFilters $filters, int $perPage = PageList::DEFAULT_SIZE): LengthAwarePaginator
    {
        $query = SupplierReturn::query()->acrossBranches()
            ->with(['supplier:id,code,name', 'branch:id,name,code',
                'receipt' => fn (BelongsTo $q) => $q->acrossBranches()->select(['id', 'number'])])
            ->withCount('lines')
            ->when($filters->supplierId, fn (Builder $q, string $id) => $q->where('supplier_id', $id))
            ->when($filters->receiptId, fn (Builder $q, string $id) => $q->where('goods_receipt_id', $id))
            ->when($filters->from, fn (Builder $q, $from) => $q->where('returned_on', '>=', $from->toDateString()))
            ->when($filters->to, fn (Builder $q, $to) => $q->where('returned_on', '<=', $to->toDateString()))
            ->when($filters->search, fn (Builder $q, string $search) => $q->where('number', 'like', Like::contains($search)));

        $sort = Sort::parse($filters->sort);
        $query->orderBy($sort->column, $sort->direction);

        if ($sort->column !== 'created_at') {
            $query->orderBy('created_at', $sort->direction);
        }

        return $query->orderBy('id', $sort->direction)->paginate($perPage);
    }
}
