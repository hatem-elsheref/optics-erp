<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Actions;

use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Data\PrescriptionData;
use App\Modules\Prescriptions\Models\Prescription;
use App\Modules\Prescriptions\Models\PrescriptionAttachment;
use App\Shared\Http\ApiError;

/**
 * Links the prescription form's pending uploads to the prescription just saved. Each must be the customer's, pending,
 * not linked and not removed (`attachment_unavailable`); at most 5 (`too_many_attachments`). Runs inside the
 * recording transaction, after the customer row is locked; the attachment rows are locked too, so the sweeper's
 * conditional delete cannot take one being linked.
 */
final class LinkAttachments
{
    public function handle(Customer $customer, Prescription $prescription, PrescriptionData $data): void
    {
        $ids = array_values(array_unique($data->attachmentIds));

        if ($ids === []) {
            return;
        }

        if (count($ids) > PrescriptionAttachment::MAX_PER_PRESCRIPTION) {
            ApiError::make('attachment_ids', 'too_many_attachments', ['max' => PrescriptionAttachment::MAX_PER_PRESCRIPTION]);
        }

        $available = PrescriptionAttachment::query()
            ->whereKey($ids)
            ->where('customer_id', $customer->id)
            ->where('pending', true)
            ->whereNull('prescription_id')
            ->standing()
            ->lockForUpdate()
            ->count();

        if ($available !== count($ids)) {
            ApiError::make('attachment_ids', 'attachment_unavailable');
        }

        PrescriptionAttachment::query()->whereKey($ids)->update([
            'prescription_id' => $prescription->id,
            'pending' => false,
            'updated_at' => now(),
        ]);
    }
}
