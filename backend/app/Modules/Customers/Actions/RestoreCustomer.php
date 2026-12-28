<?php

declare(strict_types=1);

namespace App\Modules\Customers\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Customers\Models\Customer;
use Illuminate\Support\Facades\DB;

/** Brings an archived customer back. Restoring one that is not archived changes and records nothing. */
final class RestoreCustomer
{
    public function __construct(private readonly RecordAudit $audit) {}

    public function handle(Customer $customer): Customer
    {
        return DB::transaction(function () use ($customer): Customer {
            $customer = Customer::query()->lockForUpdate()->findOrFail($customer->id);

            if ($customer->archived_at === null) {
                return $customer;
            }

            $customer->update(['archived_at' => null]);

            $this->audit->handle(new AuditEntry(event: 'customer.restored', subject: $customer, subjectLabel: $customer->name));

            return $customer;
        }, attempts: 3);
    }
}
