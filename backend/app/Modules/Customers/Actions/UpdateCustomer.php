<?php

declare(strict_types=1);

namespace App\Modules\Customers\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Customers\Data\CustomerData;
use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Support\CustomerAudit;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/** Changes the fields sent. A phone typed another way but the same number changes nothing. */
final class UpdateCustomer
{
    public function __construct(
        private readonly GuardContactPhone $contact,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(Customer $customer, CustomerData $data): Customer
    {
        return DB::transaction(function () use ($customer, $data): Customer {
            // Read again under lock, so "before" in the trail is what this write replaces.
            $customer = Customer::query()->lockForUpdate()->findOrFail($customer->id);
            $before = $customer->getRawOriginal();
            $customer->fill($data->attributes());

            if ($customer->isDirty('whatsapp_opt_in')) {
                $customer->whatsapp_opt_in_at = $customer->whatsapp_opt_in ? CarbonImmutable::now() : null;
            }

            $this->contact->handle($customer);
            $customer->save();
            $changed = array_values(array_intersect(CustomerAudit::FIELDS, array_keys($customer->getChanges())));

            if ($changed !== []) {
                $this->audit->handle(new AuditEntry(
                    event: 'customer.updated',
                    subject: $customer,
                    subjectLabel: $customer->name,
                    data: [
                        'before' => CustomerAudit::values($customer, $changed, $before),
                        'after' => CustomerAudit::values($customer, $changed),
                    ],
                ));
            }

            return $customer;
        }, attempts: 3);
    }
}
