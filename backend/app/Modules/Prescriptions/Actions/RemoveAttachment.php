<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Models\PrescriptionAttachment;
use Illuminate\Support\Facades\DB;

/**
 * Removes an attachment softly: hidden from lists and URLs at once, its file deleted by the sweeper 30 days later.
 * Removing one already removed is not found.
 */
final class RemoveAttachment
{
    public function __construct(private readonly RecordAudit $audit) {}

    public function handle(PrescriptionAttachment $attachment): void
    {
        DB::transaction(function () use ($attachment): void {
            $customer = Customer::query()->lockForUpdate()->findOrFail($attachment->customer_id);
            $attachment = PrescriptionAttachment::query()->standing()->lockForUpdate()->findOrFail($attachment->id);

            $attachment->removed_at = now()->toImmutable();
            $attachment->save();

            $this->audit->handle(new AuditEntry(
                event: 'attachment.removed',
                subject: $attachment,
                subjectLabel: $attachment->original_name,
                data: [
                    'customer_id' => $customer->id,
                    'customer_code' => $customer->code,
                    'prescription_id' => $attachment->prescription_id,
                    'original_name' => $attachment->original_name,
                ],
            ));
        }, attempts: 3);
    }
}
