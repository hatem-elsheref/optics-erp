<?php

declare(strict_types=1);

namespace App\Modules\Customers\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Auth\Models\User;
use App\Modules\Customers\Data\CustomerData;
use App\Modules\Customers\Enums\Relationship;
use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Models\Family;
use App\Modules\Customers\Support\CustomerAudit;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Documents\AllocateDocumentNumber;
use App\Shared\Documents\DocumentNumber;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * A new customer, numbered in the shop-wide sequence of the Cairo year: on their own, or straight into a family (the
 * caller holds its row locked) where the holder's phone may stand for theirs.
 */
final class CreateCustomer
{
    public function __construct(
        private readonly AllocateDocumentNumber $numbers,
        private readonly CurrentBranch $branch,
        private readonly GuardContactPhone $contact,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(CustomerData $data, User $actor, ?Family $family = null, ?Relationship $relationship = null): Customer
    {
        // Checked before a number is taken.
        $this->contact->handle($this->build($data, $family, $relationship));

        // Built inside: a retried attempt must insert afresh, not update the row the failed one rolled back.
        return DB::transaction(function () use ($data, $actor, $family, $relationship): Customer {
            $today = CarbonImmutable::now('Africa/Cairo');
            $customer = $this->build($data, $family, $relationship);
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

    private function build(CustomerData $data, ?Family $family, ?Relationship $relationship): Customer
    {
        $customer = new Customer($data->attributes());

        if ($family !== null) {
            $customer->family_id = $family->id;
            $customer->relationship = $relationship;
            $customer->setRelation('family', $family);
        }

        return $customer;
    }
}
