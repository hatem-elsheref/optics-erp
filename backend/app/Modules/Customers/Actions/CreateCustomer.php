<?php

declare(strict_types=1);

namespace App\Modules\Customers\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Auth\Models\User;
use App\Modules\Customers\Data\CustomerData;
use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Support\CustomerAudit;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Documents\AllocateDocumentNumber;
use App\Shared\Documents\DocumentNumber;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/** A new customer on their own (families come later), numbered in the shop-wide sequence of the Cairo year. */
final class CreateCustomer
{
    public function __construct(
        private readonly AllocateDocumentNumber $numbers,
        private readonly CurrentBranch $branch,
        private readonly GuardContactPhone $contact,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(CustomerData $data, User $actor): Customer
    {
        // Not in a family yet, so the phone must be their own; checked before a number is taken.
        $this->contact->handle(new Customer($data->attributes()));

        // Built inside: a retried attempt must insert afresh, not update the row the failed one rolled back.
        return DB::transaction(function () use ($data, $actor): Customer {
            $today = CarbonImmutable::now('Africa/Cairo');
            $customer = new Customer($data->attributes());
            $customer->whatsapp_opt_in_at = $customer->whatsapp_opt_in ? CarbonImmutable::now() : null;
            $customer->code = DocumentNumber::customer($today->year, $this->numbers->handle('customer', $today, shopWide: true));
            $customer->created_branch_id = $this->branch->id();
            $customer->created_by = $actor->id;
            $customer->save();

            $this->audit->handle(new AuditEntry(
                event: 'customer.created',
                subject: $customer,
                subjectLabel: $customer->name,
                data: CustomerAudit::values($customer, CustomerAudit::FIELDS),
            ));

            return $customer;
        }, attempts: 3);
    }
}
