<?php

declare(strict_types=1);

namespace App\Modules\Customers\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Auth\Models\User;
use App\Modules\Customers\Data\CustomerData;
use App\Modules\Customers\Data\FamilyMemberData;
use App\Modules\Customers\Enums\Relationship;
use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Models\Family;
use App\Shared\Http\ApiError;
use Illuminate\Support\Facades\DB;

/**
 * Adds a member to the customer's family; a customer on their own becomes the holder of a new one, which needs their
 * phone. A new member is created as any customer, and may go without a phone because the holder has one. An existing
 * customer in another family comes only with `move`, leaving that family by its rules (LeaveFamily).
 *
 * Locks customers, then family rows in id order.
 */
final class AddFamilyMember
{
    public function __construct(
        private readonly CreateCustomer $createCustomer,
        private readonly LeaveFamily $leaveFamily,
        private readonly RecordAudit $audit,
    ) {}

    /** @return Customer the customer whose family it is */
    public function handle(Customer $customer, FamilyMemberData $data, User $actor): Customer
    {
        // Everything read inside: a retried attempt starts from what is stored.
        return DB::transaction(function () use ($customer, $data, $actor): Customer {
            $customer = Customer::query()->lockForUpdate()->findOrFail($customer->id);

            if ($data->customer !== null) {
                $this->create($customer, $data->customer, $data->relationship, $actor);
            } else {
                $this->attach($customer, (string) $data->customerId, $data->relationship, $data->move);
            }

            return $customer->refresh();
        }, attempts: 3);
    }

    private function create(Customer $customer, CustomerData $data, Relationship $relationship, User $actor): void
    {
        $family = $this->familyOf($customer);
        $member = $this->createCustomer->handle($data, $actor, $family, $relationship);
        $this->added($family, $member, $relationship);
    }

    private function attach(Customer $customer, string $memberId, Relationship $relationship, bool $move): void
    {
        $member = Customer::query()->lockForUpdate()->findOrFail($memberId);

        if ($member->id === $customer->id || ($member->family_id !== null && $member->family_id === $customer->family_id)) {
            ApiError::make('customer_id', 'already_member');
        }

        if ($member->family_id !== null && ! $move) {
            ApiError::make('customer_id', 'already_in_family', ['family_id' => $member->family_id]);
        }

        $from = $member->family_id;
        // Both families locked together, in one order, before either changes.
        $locked = Family::query()->whereKey(array_filter([$customer->family_id, $from]))->orderBy('id')->lockForUpdate()->get();
        $family = $this->familyOf($customer, $locked->find($customer->family_id));
        $dissolved = $from === null ? false : $this->leaveFamily->handle($locked->findOrFail($from), $member, false, 'customer_id');

        $member->update(['family_id' => $family->id, 'relationship' => $relationship]);

        if ($from === null) {
            $this->added($family, $member, $relationship);

            return;
        }

        $this->audit->handle(new AuditEntry(
            event: 'family.member_moved',
            subject: $family,
            subjectLabel: $this->label($family),
            data: [
                'customer_id' => $member->id,
                'name' => $member->name,
                'relationship' => $relationship->value,
                'from_family_id' => $from,
                'dissolved' => $dissolved,
            ],
        ));
    }

    /** The customer's family, locked; made around them as holder when they have none. */
    private function familyOf(Customer $customer, ?Family $locked = null): Family
    {
        if ($customer->family_id !== null) {
            $family = $locked ?? Family::query()->lockForUpdate()->findOrFail($customer->family_id);
            $family->load('holder');

            return $family;
        }

        if ($customer->mobile === null) {
            ApiError::make('customer', 'holder_needs_phone');
        }

        $family = Family::query()->create(['holder_customer_id' => $customer->id]);
        $customer->update(['family_id' => $family->id, 'relationship' => Relationship::Holder]);
        $family->setRelation('holder', $customer);

        return $family;
    }

    private function added(Family $family, Customer $member, Relationship $relationship): void
    {
        $this->audit->handle(new AuditEntry(
            event: 'family.member_added',
            subject: $family,
            subjectLabel: $this->label($family),
            data: ['customer_id' => $member->id, 'name' => $member->name, 'relationship' => $relationship->value],
        ));
    }

    private function label(Family $family): ?string
    {
        return $family->name ?? $family->holder?->name;
    }
}
