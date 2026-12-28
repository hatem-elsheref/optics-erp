<?php

declare(strict_types=1);

namespace App\Modules\Customers\Queries;

use App\Modules\Customers\Models\Customer;
use App\Shared\Phone\Phone;
use Illuminate\Database\Eloquent\Collection;

/** The duplicate guard: customers, archived or not, whose own or alternative number is this one, however typed. */
final class LookupByPhone
{
    public const LIMIT = 10;

    /** @return Collection<int, Customer> oldest first */
    public function handle(string $phone): Collection
    {
        $digits = Phone::searchDigits($phone);

        return Customer::query()
            ->where(fn ($query) => $query->where('mobile_search', $digits)->orWhere('mobile_alt_search', $digits))
            ->orderBy('created_at')
            ->orderBy('id')
            ->limit(self::LIMIT)
            ->get(['id', 'code', 'name', 'family_id', 'archived_at']);
    }
}
