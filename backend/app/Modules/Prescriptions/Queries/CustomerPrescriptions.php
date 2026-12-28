<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Queries;

use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Models\Prescription;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;

/** A customer's prescriptions, corrected ones included, newest exam first (then newest recorded), in fixed queries. */
final class CustomerPrescriptions
{
    /** @return LengthAwarePaginator<int, Prescription> */
    public function handle(Customer $customer, int $perPage): LengthAwarePaginator
    {
        return self::withListed(Prescription::query()->where('customer_id', $customer->id))
            ->orderByDesc('examined_on')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage);
    }

    /**
     * What PrescriptionListResource shows.
     *
     * @param  Builder<Prescription>  $query
     * @return Builder<Prescription>
     */
    public static function withListed(Builder $query): Builder
    {
        return $query
            ->with(['lines', 'branch:id,code,name', 'examiner:id,name', 'correction:id,corrects_id'])
            ->withCount(['attachments' => fn ($attachments) => $attachments->standing()]);
    }
}
