<?php

declare(strict_types=1);

namespace App\Modules\Customers\Queries;

use App\Modules\Customers\Data\CustomerFilters;
use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Models\Prescription;
use App\Shared\Database\Like;
use App\Shared\Database\Sort;
use App\Shared\Documents\DocumentNumber;
use App\Shared\Http\PageList;
use App\Shared\Phone\Phone;
use App\Shared\Text\ArabicSearch;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

/**
 * The customer list and its search, newest first unless asked otherwise. Archived customers only when asked.
 *
 * A search of 2 characters or more finds the start of a code, the number part of a code typed alone (see
 * codeNumber()), the name however its Arabic letters are written, and, when 4 digits or more were typed, those digits
 * in either phone number (see digits()); with a phone match comes the rest of that family. An exact code (or code
 * number) or phone comes first. Each row carries `last_exam_on`: the exam date of the latest prescription (corrected
 * ones left out), which `sort=last_exam` orders by, never examined as the oldest.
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
        $customers = Customer::query()->select('customers.*')->selectSub(
            Prescription::query()->standing()->whereColumn('prescriptions.customer_id', 'customers.id')->selectRaw('max(examined_on)'),
            'last_exam_on',
        )->with([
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

        // MySQL puts nulls first going up and last going down: never examined is the oldest.
        $customers->orderBy($sort->column === 'last_exam' ? 'last_exam_on' : $sort->column, $sort->direction);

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
        $digits = $this->digits($search);
        $phone = fn (Builder $query) => $query
            ->where('mobile_search', 'like', Like::contains($digits))
            ->orWhere('mobile_alt_search', 'like', Like::contains($digits));

        $codeNumber = $this->codeNumber($search);

        $customers->where(function (Builder $query) use ($search, $digits, $phone, $codeNumber): void {
            $query->where('code', 'like', addcslashes($search, '%_\\').'%')
                ->orWhere('name_search', 'like', Like::contains(ArabicSearch::normalise($search)));

            if ($codeNumber !== null) {
                $query->orWhere('code', 'like', $codeNumber);
            }

            if ($digits !== '') {
                $query->orWhere($phone)
                    ->orWhereIn('family_id', Customer::query()->select('family_id')->whereNotNull('family_id')->where($phone));
            }
        });

        // Without a code number the second test is the code as typed, its wildcards escaped: "%" is not exact.
        $customers->orderByRaw(
            'case when code = ? or code like ? or mobile_search = ? or mobile_alt_search = ? then 0 else 1 end',
            [$search, $codeNumber ?? addcslashes($search, '%_\\'), $digits, $digits],
        );
    }

    /**
     * The codes (a LIKE pattern) a code's number part finds: 3 to 6 digits are the serial in any year, zeros in front
     * or not (123, 000123: C-____-000123); a year, a dash and the serial are that one code (2026-123: C-2026-000123).
     * Null for any other search.
     */
    private function codeNumber(string $search): ?string
    {
        $search = Phone::asciiDigits($search);

        if (preg_match('/^\d{3,6}$/', $search) === 1) {
            return 'C-____-'.str_pad($search, 6, '0', STR_PAD_LEFT);
        }

        if (preg_match('/^(\d{4})-(\d{1,6})$/', $search, $match) === 1) {
            return DocumentNumber::customer((int) $match[1], (int) $match[2]);
        }

        return null;
    }

    /**
     * The digits to look for in phones, or '' for none. Fewer than 4 typed would match half the phone book. Normalised
     * when that leaves 4 or more; otherwise as typed (less a leading 00), so last digits starting 0 (0123) still match,
     * unless a country was typed (+2010 is 10): that is the start of a number, not its end.
     */
    private function digits(string $search): string
    {
        $typed = Phone::typedDigits($search);

        if (strlen($typed) < 4) {
            return '';
        }

        $normalised = Phone::searchDigits($search);

        if (strlen($normalised) >= 4) {
            return $normalised;
        }

        $typed = (string) preg_replace('/^00/', '', $typed);

        return str_starts_with(ltrim($search), '+') || strlen($typed) < 4 ? '' : $typed;
    }
}
