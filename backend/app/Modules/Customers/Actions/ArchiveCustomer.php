<?php

declare(strict_types=1);

namespace App\Modules\Customers\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Customers\Models\Customer;
use App\Shared\Http\ApiError;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Hides a customer from the list and search; nothing is deleted. A family's holder stays until another member is made
 * holder. Archiving an archived customer changes and records nothing.
 */
final class ArchiveCustomer
{
    public function __construct(private readonly RecordAudit $audit) {}

    public function handle(Customer $customer): Customer
    {
        return DB::transaction(function () use ($customer): Customer {
            $customer = Customer::query()->lockForUpdate()->findOrFail($customer->id);

            if ($customer->archived_at !== null) {
                return $customer;
            }

            if ($customer->family_id !== null
                && $customer->family?->holder_customer_id === $customer->id
                && Customer::query()->where('family_id', $customer->family_id)->whereKeyNot($customer->id)->exists()) {
                ApiError::make('customer', 'holder_change_required');
            }

            $customer->update(['archived_at' => CarbonImmutable::now()]);

            $this->audit->handle(new AuditEntry(event: 'customer.archived', subject: $customer, subjectLabel: $customer->name));

            return $customer;
        }, attempts: 3);
    }
}
