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
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;

/**
 * Adds a member to the customer's family; a customer on their own becomes the holder of a new one, which needs their
 * phone. A new member is created as any customer, and may go without a phone because the holder has one. An existing
 * customer in another family comes only with `move`, leaving that family by its rules (LeaveFamily). Archived customers
 * neither receive nor become members.
 *
 * Locks every customer row it touches in id order (the customer, the member, the rest of the member's old family), then
 * family rows in id order.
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
            if ($data->customer !== null) {
                $this->create($customer->id, $data->customer, $data->relationship, $actor);
            } else {
                $this->attach($customer->id, (string) $data->customerId, $data->relationship, $data->move);
            }

            return Customer::query()->findOrFail($customer->id);
        }, attempts: 3);
    }

    private function create(string $customerId, CustomerData $data, Relationship $relationship, User $actor): void
    {
        $customer = Customer::query()->lockForUpdate()->findOrFail($customerId);
        $this->refuseArchived($customer, 'customer');

        $family = $this->familyOf($customer, $customer->family_id === null
            ? null
            : Family::query()->lockForUpdate()->findOrFail($customer->family_id));
        $member = $this->createCustomer->handle($data, $actor, $family, $relationship);
        $this->added($family, $member, $relationship);
    }

    private function attach(string $customerId, string $memberId, Relationship $relationship, bool $move): void
    {
        [$customer, $member, $others] = $this->lockCustomers($customerId, $memberId);
        $this->refuseArchived($customer, 'customer');
        $this->refuseArchived($member, 'customer_id');

        if ($member->id === $customer->id || ($member->family_id !== null && $member->family_id === $customer->family_id)) {
            ApiError::make('customer_id', 'already_member');
        }

        if ($member->family_id !== null && ! $move) {
            ApiError::make('customer_id', 'already_in_family', ['family_id' => $member->family_id]);
        }

        $from = $member->family_id;
        // Both families locked together, in one order, before either changes.
        $locked = Family::query()->whereKey(array_filter([$customer->family_id, $from]))->orderBy('id')->lockForUpdate()->get();
        $family = $this->familyOf($customer, $customer->family_id === null ? null : $locked->find($customer->family_id));
        $dissolved = $from !== null && $this->leaveFamily->handle($locked->findOrFail($from), $member, $others, false, 'customer_id');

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

    /**
     * The customer, the member and the other members of the member's family, locked in one id-ordered read. Which family
     * that is comes from a read before the lock; should it have changed by the time the rows are locked, read again.
     *
     * @return array{Customer, Customer, Collection<int, Customer>}
     */
    private function lockCustomers(string $customerId, string $memberId): array
    {
        while (true) {
            $from = Customer::query()->whereKey($memberId)->value('family_id');
            $rows = Customer::query()
                ->where(fn ($query) => $query->whereKey([$customerId, $memberId])
                    ->when($from !== null, fn ($query) => $query->orWhere('family_id', $from)))
                ->orderBy('id')->lockForUpdate()->get();
            $customer = $rows->find($customerId) ?? throw (new ModelNotFoundException)->setModel(Customer::class, [$customerId]);
            $member = $rows->find($memberId) ?? throw (new ModelNotFoundException)->setModel(Customer::class, [$memberId]);

            if ($member->family_id === $from) {
                $others = $rows->filter(fn (Customer $row): bool => $from !== null && $row->family_id === $from && $row->id !== $memberId);

                return [$customer, $member, $others->values()];
            }
        }
    }

    private function refuseArchived(Customer $customer, string $field): void
    {
        if ($customer->archived_at !== null) {
            ApiError::make($field, 'customer_archived');
        }
    }

    /** The customer's family (already locked), or one made around them as holder when they have none. */
    private function familyOf(Customer $customer, ?Family $locked): Family
    {
        if ($locked !== null) {
            return $locked->load('holder');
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
