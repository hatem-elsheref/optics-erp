<?php

declare(strict_types=1);

namespace App\Modules\Customers\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Customers\Data\FamilyData;
use App\Modules\Customers\Enums\Relationship;
use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Models\Family;
use App\Modules\Customers\Support\StaleFamilyRead;
use App\Shared\Http\ApiError;
use Illuminate\Support\Facades\DB;

/**
 * Renames a family or hands it to another member. The new holder is an active member with a phone of their own; the old
 * holder takes the relationship that mirrors the new holder's (a child's old holder is their parent). Each change that
 * happens is audited: `family.renamed`, `family.holder_changed`.
 *
 * For a holder change, locks the current holder (read before the transaction, see StaleFamilyRead) and the one named, in
 * id order, then the family row.
 */
final class UpdateFamily
{
    public function __construct(private readonly RecordAudit $audit) {}

    public function handle(Family $family, FamilyData $data): Family
    {
        return StaleFamilyRead::retry(function () use ($family, $data): Family {
            // The current holder is read before the transaction, and checked against the locked family row inside it.
            $current = $data->has('holder_id') ? Family::query()->whereKey($family->id)->value('holder_customer_id') : null;

            return DB::transaction(fn (): Family => $this->update($family->id, $data, $current), attempts: 3);
        }, 'holder_id');
    }

    private function update(string $familyId, FamilyData $data, ?string $current): Family
    {
        $customers = $data->has('holder_id')
            ? Customer::query()->whereIn('id', array_values(array_unique(array_filter([$current, $data->holderId]))))
                ->orderBy('id')->lockForUpdate()->get()
            : null;
        $family = Family::query()->lockForUpdate()->findOrFail($familyId);

        if ($customers !== null && $family->holder_customer_id !== $current) {
            throw new StaleFamilyRead;
        }

        if ($data->has('name') && $family->name !== $data->name) {
            $this->audit->handle(new AuditEntry(
                event: 'family.renamed',
                subject: $family,
                subjectLabel: $data->name ?? $family->name,
                data: ['before' => $family->name, 'after' => $data->name],
            ));
            $family->name = $data->name;
        }

        if ($customers !== null && $family->holder_customer_id !== $data->holderId) {
            $this->changeHolder($family, $customers->find($data->holderId), $customers->find($family->holder_customer_id));
        }

        $family->save();

        return $family;
    }

    private function changeHolder(Family $family, ?Customer $holder, ?Customer $old): void
    {
        match (true) {
            $holder === null || $holder->family_id !== $family->id => ApiError::make('holder_id', 'not_member'),
            $holder->archived_at !== null => ApiError::make('holder_id', 'holder_archived'),
            $holder->mobile === null => ApiError::make('holder_id', 'holder_needs_phone'),
            default => null,
        };

        $old?->update(['relationship' => Relationship::ofOldHolder($holder->relationship)]);
        $holder->update(['relationship' => Relationship::Holder]);
        $family->holder_customer_id = $holder->id;

        $this->audit->handle(new AuditEntry(
            event: 'family.holder_changed',
            subject: $family,
            subjectLabel: $family->name ?? $holder->name,
            data: ['from' => $old?->id, 'to' => $holder->id, 'from_name' => $old?->name, 'to_name' => $holder->name],
        ));
    }
}
