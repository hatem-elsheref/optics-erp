<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Resources;

use App\Modules\Prescriptions\Models\Prescription;
use App\Modules\Prescriptions\Models\PrescriptionLine;
use App\Modules\Prescriptions\Support\OpticalRules;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A prescription in the history and in compare: its values and lines, what corrected it (`corrected_by`, an id) and
 * how many standing attachments it has. Needs what CustomerPrescriptions::withListed loads.
 *
 * @property-read Prescription $resource
 */
final class PrescriptionListResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $prescription = $this->resource;

        return [
            'id' => $prescription->id,
            'number' => $prescription->number,
            'customer_id' => $prescription->customer_id,
            'branch' => [
                'id' => $prescription->branch->id, 'code' => $prescription->branch->code, 'name' => $prescription->branch->name,
            ],
            'source' => $prescription->source->value,
            'examiner' => $prescription->examiner === null
                ? null
                : ['id' => $prescription->examiner->id, 'name' => $prescription->examiner->name],
            'doctor_name' => $prescription->doctor_name,
            'clinic_name' => $prescription->clinic_name,
            'issued_on' => $prescription->issued_on?->toDateString(),
            'examined_on' => $prescription->examined_on->toDateString(),
            'purpose' => $prescription->purpose,
            'recall_months' => $prescription->recall_months,
            'pd_binocular' => OpticalRules::format($prescription->pd_binocular),
            'notes' => $prescription->notes,
            'corrects_id' => $prescription->corrects_id,
            'corrected_by' => $prescription->correction?->id,
            'lines' => $prescription->lines
                ->map(fn (PrescriptionLine $line): array => (new LineResource($line))->toArray($request))
                ->values()
                ->all(),
            'attachments_count' => (int) $prescription->attachments_count,
            'created_at' => $prescription->created_at?->toIso8601String(),
        ];
    }
}
