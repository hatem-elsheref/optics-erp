<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Queries;

use App\Modules\Auth\Models\User;
use App\Modules\Suppliers\Data\ReceiptFilters;
use App\Modules\Suppliers\Enums\PaymentStatus;
use App\Modules\Suppliers\Enums\ReceiptStatus;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Shared\Database\Like;
use App\Shared\Database\Sort;
use App\Shared\Http\PageList;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

/** Receipts of the current branch, or of every branch the viewer may work in; newest receipt date first by default. */
final class ListReceipts
{
    /** @return LengthAwarePaginator<int, GoodsReceipt> */
    public function handle(ReceiptFilters $filters, User $viewer, int $perPage = PageList::DEFAULT_SIZE): LengthAwarePaginator
    {
        $query = $filters->allBranches
            ? GoodsReceipt::query()->acrossBranches()->whereIn('branch_id', $viewer->allowedBranchIds())
            : GoodsReceipt::query();

        $query->with(['supplier:id,code,name', 'branch:id,name,code'])->withCount('lines')
            ->when($filters->supplierId, fn (Builder $q, string $id) => $q->where('supplier_id', strtolower($id)))
            ->when($filters->status, fn (Builder $q, ReceiptStatus $status) => $q->where('status', $status->value))
            ->when($filters->from, fn (Builder $q, $from) => $q->where('received_on', '>=', $from->toDateString()))
            ->when($filters->to, fn (Builder $q, $to) => $q->where('received_on', '<=', $to->toDateString()))
            ->when($filters->search, fn (Builder $q, string $search) => $q->where(fn (Builder $q) => $q
                ->where('number', 'like', Like::contains($search))
                ->orWhere('supplier_invoice_no', 'like', Like::contains($search))));

        if ($filters->paymentStatuses !== []) {
            $this->wherePaymentStatus($query, $filters->paymentStatuses);
        }

        $sort = Sort::parse($filters->sort);
        $query->orderBy($sort->column, $sort->direction);

        if ($sort->column !== 'created_at') {
            $query->orderBy('created_at', $sort->direction);
        }

        return $query->orderBy('id', $sort->direction)->paginate($perPage);
    }

    /**
     * Posted receipts in any of these states (PaymentStatus::of in SQL: left = total − paid − returned).
     *
     * @param  Builder<GoodsReceipt>  $query
     * @param  list<PaymentStatus>  $statuses
     */
    private function wherePaymentStatus(Builder $query, array $statuses): void
    {
        $query->where('status', ReceiptStatus::Posted->value)->where(function (Builder $q) use ($statuses): void {
            foreach ($statuses as $status) {
                match ($status) {
                    PaymentStatus::Paid => $q->orWhereRaw('paid + returned >= total'),
                    PaymentStatus::Partial => $q->orWhere(
                        fn (Builder $q) => $q->where('paid', '>', 0)->whereRaw('paid + returned < total'),
                    ),
                    PaymentStatus::Unpaid => $q->orWhere(fn (Builder $q) => $q->where('paid', 0)->whereRaw('paid + returned < total')),
                };
            }
        });
    }
}
