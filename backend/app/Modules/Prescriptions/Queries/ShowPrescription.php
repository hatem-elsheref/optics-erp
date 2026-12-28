<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Queries;

use App\Modules\Prescriptions\Models\Prescription;

/** A prescription with what PrescriptionResource shows: standing attachments only, oldest first. */
final class ShowPrescription
{
    public function handle(Prescription $prescription): Prescription
    {
        return $prescription->load([
            'lines', 'branch:id,code,name', 'examiner:id,name', 'recorder:id,name', 'correction:id,number,corrects_id',
            'corrects:id,number', 'customer:id,code,name',
            'attachments' => fn ($attachments) => $attachments->standing()->with('uploader:id,name')->orderBy('created_at')->orderBy('id'),
        ]);
    }
}
