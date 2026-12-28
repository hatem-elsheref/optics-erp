<?php

declare(strict_types=1);

namespace App\Modules\Customers\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Customers\Data\FamilyData;
use App\Modules\Customers\Enums\Relationship;
use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Models\Family;
use App\Shared\Http\ApiError;
use Illuminate\Support\Facades\DB;

/**
 * Renames a family or hands it to another member. The new holder is an active member with a phone of their own; the old
 * holder takes the relationship that mirrors the new holder's (a child's old holder is their parent). Only a holder
 * change is audited.
 */
final class UpdateFamily
{
    public function __construct(private readonly RecordAudit $audit) {}

    public function handle(Family $family, FamilyData $data): Family
    {
        return DB::transaction(function () use ($family, $data): Family {
            // Customers before the family row, as everywhere else.
            $holder = $data->has('holder_id') ? Customer::query()->lockForUpdate()->find($data->holderId) : null;
            $family = Family::query()->lockForUpdate()->findOrFail($family->id);

            if ($data->has('name')) {
                $family->name = $data->name;
            }

            if ($data->has('holder_id') && $family->holder_customer_id !== $data->holderId) {
                $this->changeHolder($family, $holder);
            }

            $family->save();

            return $family;
        }, attempts: 3);
    }

    private function changeHolder(Family $family, ?Customer $holder): void
    {
        match (true) {
            $holder === null || $holder->family_id !== $family->id => ApiError::make('holder_id', 'not_member'),
            $holder->archived_at !== null => ApiError::make('holder_id', 'holder_archived'),
            $holder->mobile === null => ApiError::make('holder_id', 'holder_needs_phone'),
            default => null,
        };

        $old = Customer::query()->lockForUpdate()->find($family->holder_customer_id);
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
