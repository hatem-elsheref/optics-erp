<?php

declare(strict_types=1);

namespace App\Modules\Customers\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Models\Family;
use Illuminate\Support\Facades\DB;

/**
 * Takes a member out of the family, on their own afterwards, so they need a phone. The holder stays until another is
 * made holder; a family of two dissolves (see LeaveFamily). Someone not in this family is a 404.
 */
final class RemoveFamilyMember
{
    public function __construct(
        private readonly LeaveFamily $leaveFamily,
        private readonly RecordAudit $audit,
    ) {}

    /** @return Family|null the family left, null when it dissolved */
    public function handle(Family $family, Customer $member): ?Family
    {
        return DB::transaction(function () use ($family, $member): ?Family {
            $member = Customer::query()->where('family_id', $family->id)->lockForUpdate()->findOrFail($member->id);
            $family = Family::query()->with('holder')->lockForUpdate()->findOrFail($family->id);
            $label = $family->name ?? $family->holder?->name;

            $dissolved = $this->leaveFamily->handle($family, $member, true, 'customer');

            $this->audit->handle(new AuditEntry(
                event: 'family.member_removed',
                subject: $family,
                subjectLabel: $label,
                data: ['customer_id' => $member->id, 'name' => $member->name, 'dissolved' => $dissolved],
            ));

            return $dissolved ? null : $family;
        }, attempts: 3);
    }
}
