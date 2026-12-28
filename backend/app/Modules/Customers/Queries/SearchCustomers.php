<?php

declare(strict_types=1);

namespace App\Modules\Customers\Queries;

use App\Modules\Customers\Data\CustomerFilters;
use App\Modules\Customers\Models\Customer;
use App\Shared\Database\Like;
use App\Shared\Database\Sort;
use App\Shared\Http\PageList;
use App\Shared\Phone\Phone;
use App\Shared\Text\ArabicSearch;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

/**
 * The customer list and its search, newest first unless asked otherwise. Archived customers only when asked.
 *
 * A search of 2 characters or more finds the start of a code, the name however its Arabic letters are written, and,
 * when it has 4 digits or more, those digits in either phone number; with a phone match comes the rest of that family.
 * An exact code or phone comes first.
 */
final class SearchCustomers
{
    /** @return LengthAwarePaginator<int, Customer> */
    public function handle(CustomerFilters $filters, int $perPage = PageList::DEFAULT_SIZE): LengthAwarePaginator
    {
        return $this->matching($filters)->paginate($perPage);
    }

    /**
     * Narrowed and ordered as asked, with what a row shows. For the list and its export.
     *
     * @return Builder<Customer>
     */
    public function matching(CustomerFilters $filters): Builder
    {
        $customers = Customer::query()->with([
            'family' => fn ($query) => $query->withCount('members'),
            'createdBranch:id,name',
        ]);

        $filters->archived ? $customers->whereNotNull('archived_at') : $customers->whereNull('archived_at');

        if ($filters->hasFamily !== null) {
            $filters->hasFamily ? $customers->whereNotNull('family_id') : $customers->whereNull('family_id');
        }

        if ($filters->due !== null) {
            $this->due($customers, $filters->due);
        }

        $search = trim($filters->search ?? '');

        if (mb_strlen($search) >= 2) {
            $this->search($customers, $search);
        }

        $sort = Sort::parse($filters->sort);

        // No prescriptions yet: every last exam is unknown, so the id alone orders them.
        if ($sort->column !== 'last_exam') {
            $customers->orderBy($sort->column, $sort->direction);
        }

        return $customers->orderBy('id', $sort->direction);
    }

    /**
     * @param  Builder<Customer>  $customers
     * @param  'overdue'|'this_month'  $due
     */
    private function due(Builder $customers, string $due): void
    {
        $today = CarbonImmutable::now('Africa/Cairo');

        if ($due === 'overdue') {
            $customers->where('next_exam_due_on', '<', $today->toDateString());

            return;
        }

        // From today, so nothing is both overdue and due this month.
        $customers->whereBetween('next_exam_due_on', [$today->toDateString(), $today->endOfMonth()->toDateString()]);
    }

    /** @param  Builder<Customer>  $customers */
    private function search(Builder $customers, string $search): void
    {
        // Fewer than 4 digits once normalised (+2010 is 10) would match half the phone book; none would match every number.
        $digits = Phone::searchDigits($search);
        $digits = strlen($digits) >= 4 ? $digits : '';
        $phone = fn (Builder $query) => $query
            ->where('mobile_search', 'like', Like::contains($digits))
            ->orWhere('mobile_alt_search', 'like', Like::contains($digits));

        $customers->where(function (Builder $query) use ($search, $digits, $phone): void {
            $query->where('code', 'like', addcslashes($search, '%_\\').'%')
                ->orWhere('name_search', 'like', Like::contains(ArabicSearch::normalise($search)));

            if ($digits !== '') {
                $query->orWhere($phone)
                    ->orWhereIn('family_id', Customer::query()->select('family_id')->whereNotNull('family_id')->where($phone));
            }
        });

        $customers->orderByRaw(
            'case when code = ? or mobile_search = ? or mobile_alt_search = ? then 0 else 1 end',
            [$search, $digits, $digits],
        );
    }
}
