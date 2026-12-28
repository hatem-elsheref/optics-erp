<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Actions;

use App\Modules\Auth\Models\User;
use App\Modules\Prescriptions\Data\PrescriptionData;
use App\Modules\Prescriptions\Models\Prescription;

/**
 * Replaces a prescription with a corrected one for the same customer, recorded in the current branch. The original
 * stays as it was, marked corrected by the new one; the customer's recall follows the new latest.
 */
final class CorrectPrescription
{
    public function __construct(private readonly RecordPrescription $record) {}

    public function handle(Prescription $original, PrescriptionData $data, User $actor): Prescription
    {
        return $this->record->handle($original->customer, $data, $actor, corrects: $original);
    }
}
