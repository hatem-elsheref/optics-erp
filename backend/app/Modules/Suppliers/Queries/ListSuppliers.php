<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Queries;

use App\Modules\Suppliers\Data\SupplierFilters;
use App\Modules\Suppliers\Models\Supplier;
use App\Shared\Database\Like;
use App\Shared\Database\Sort;
use App\Shared\Http\PageList;
use App\Shared\Phone\Phone;
use App\Shared\Text\ArabicSearch;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

/**
 * The supplier list, shop-wide, by name unless asked otherwise; archived suppliers only when asked. Each row carries
 * `last_activity_on` (the latest ledger date), which `sort=last_activity` orders by (none: the oldest).
 *
 * A search of 2 characters or more finds the start of a code, the number part of a code typed alone (3 to 6 digits:
 * 12 → S-000012), the name however its Arabic letters are written, and with 4 digits or more typed, those digits in the
 * mobile (Phone::searchTerm(), as customers). An exact code or mobile comes first.
 */
final class ListSuppliers
{
    /** @return LengthAwarePaginator<int, Supplier> */
    public function handle(SupplierFilters $filters, int $perPage = PageList::DEFAULT_SIZE): LengthAwarePaginator
    {
        $suppliers = Supplier::query()->select('suppliers.*')->withLastActivity();

        $filters->archived ? $suppliers->whereNotNull('archived_at') : $suppliers->whereNull('archived_at');

        $search = trim($filters->search ?? '');

        if (mb_strlen($search) >= 2) {
            $this->search($suppliers, $search);
        }

        $sort = Sort::parse($filters->sort);
        // MySQL puts nulls first going up and last going down: no activity is the oldest.
        $suppliers->orderBy($sort->column === 'last_activity' ? 'last_activity_on' : $sort->column, $sort->direction);

        return $suppliers->orderBy('id', $sort->direction)->paginate($perPage);
    }

    /** @param  Builder<Supplier>  $suppliers */
    private function search(Builder $suppliers, string $search): void
    {
        $digits = Phone::searchTerm($search);
        $number = Phone::asciiDigits($search);
        $code = preg_match('/^\d{3,6}$/', $number) === 1 ? 'S-'.str_pad($number, 6, '0', STR_PAD_LEFT) : null;

        $suppliers->where(function (Builder $query) use ($search, $digits, $code): void {
            $query->where('code', 'like', addcslashes($search, '%_\\').'%')
                ->orWhere('name_search', 'like', Like::contains(ArabicSearch::normalise($search)));

            if ($code !== null) {
                $query->orWhere('code', $code);
            }

            if ($digits !== '') {
                $query->orWhere('mobile_search', 'like', Like::contains($digits));
            }
        });

        $suppliers->orderByRaw(
            'case when code = ? or code = ? or mobile_search = ? then 0 else 1 end',
            [$search, $code ?? $search, $digits],
        );
    }
}
