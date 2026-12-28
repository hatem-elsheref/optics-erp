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
use App\Modules\Customers\Support\StaleFamilyRead;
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
 * family rows in id order. An attach reads which rows those are before its transaction (StaleFamilyRead).
 */
final class AddFamilyMember
{
    public function __construct(
        private readonly CreateCustomer $createCustomer,
        private readonly LeaveFamily $leaveFamily,
        private readonly RecordAudit $audit,
    ) {}

    /** @return string the id of the member added (new or attached); `$customer` is refreshed */
    public function handle(Customer $customer, FamilyMemberData $data, User $actor): string
    {
        if ($data->customer !== null) {
            // Everything read inside: a retried attempt starts from what is stored.
            $memberId = DB::transaction(
                fn (): string => $this->create($customer->id, $data->customer, $data->relationship, $actor),
                attempts: 3,
            );
        } else {
            $memberId = (string) $data->customerId;
            StaleFamilyRead::retry(function () use ($customer, $data, $memberId): void {
                // Which rows to lock is read before the transaction, and checked against the locked rows inside it.
                $from = Customer::query()->whereKey($memberId)->value('family_id');
                $family = $from === null ? [] : Customer::query()->where('family_id', $from)->pluck('id')->all();
                $ids = [$customer->id, $memberId, ...$family];

                DB::transaction(
                    fn () => $this->attach($customer->id, $memberId, $from, $ids, $data->relationship, $data->move),
                    attempts: 3,
                );
            }, 'customer_id');
        }

        $customer->refresh();

        return $memberId;
    }

    /** @return string the new member's id */
    private function create(string $customerId, CustomerData $data, Relationship $relationship, User $actor): string
    {
        $customer = Customer::query()->lockForUpdate()->findOrFail($customerId);
        $this->refuseArchived($customer, 'customer');

        $family = $this->familyOf($customer, $customer->family_id === null
            ? null
            : Family::query()->lockForUpdate()->findOrFail($customer->family_id));
        $member = $this->createCustomer->handle($data, $actor, $family, $relationship);
        $this->added($family, $member, $relationship);

        return $member->id;
    }

    /** @param  list<string>  $ids  the customer, the member and the members of `$from`, as read before the transaction */
    private function attach(string $customerId, string $memberId, ?string $from, array $ids, Relationship $relationship, bool $move): void
    {
        [$customer, $member, $others] = $this->lockCustomers($customerId, $memberId, $from, $ids);
        $this->refuseArchived($customer, 'customer');
        $this->refuseArchived($member, 'customer_id');

        if ($member->id === $customer->id || ($member->family_id !== null && $member->family_id === $customer->family_id)) {
            ApiError::make('customer_id', 'already_member');
        }

        if ($member->family_id !== null && ! $move) {
            ApiError::make('customer_id', 'already_in_family', ['family_id' => $member->family_id]);
        }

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
     * The customer, the member and the other members of the member's family, locked in one id-ordered read of the ids
     * read before the transaction. Stale when the member has since changed family or that family has gained someone.
     *
     * @param  list<string>  $ids
     * @return array{Customer, Customer, Collection<int, Customer>}
     */
    private function lockCustomers(string $customerId, string $memberId, ?string $from, array $ids): array
    {
        $rows = Customer::query()->whereIn('id', array_values(array_unique($ids)))->orderBy('id')->lockForUpdate()->get();
        $customer = $rows->find($customerId) ?? throw (new ModelNotFoundException)->setModel(Customer::class, [$customerId]);
        $member = $rows->find($memberId) ?? throw (new ModelNotFoundException)->setModel(Customer::class, [$memberId]);

        if ($member->family_id !== $from) {
            throw new StaleFamilyRead;
        }

        $others = $rows
            ->filter(fn (Customer $row): bool => $from !== null && $row->family_id === $from && $row->id !== $memberId)
            ->values();

        // A locking read sees the latest rows, so a member who joined since the first read shows here.
        if ($from !== null && Customer::query()->where('family_id', $from)->lockForUpdate()->count() !== $others->count() + 1) {
            throw new StaleFamilyRead;
        }

        return [$customer, $member, $others];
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
