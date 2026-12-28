<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Resources;

use App\Modules\Prescriptions\Models\Prescription;
use App\Modules\Prescriptions\Models\PrescriptionAttachment;
use App\Modules\Prescriptions\Models\PrescriptionLine;
use App\Modules\Prescriptions\Support\OpticalRules;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A whole prescription. Needs what ShowPrescription loads.
 *
 * @property-read Prescription $resource
 */
final class PrescriptionResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $prescription = $this->resource;

        return [
            'id' => $prescription->id,
            'number' => $prescription->number,
            'customer_id' => $prescription->customer_id,
            'customer' => [
                'id' => $prescription->customer->id, 'code' => $prescription->customer->code, 'name' => $prescription->customer->name,
            ],
            'branch' => [
                'id' => $prescription->branch->id, 'code' => $prescription->branch->code, 'name' => $prescription->branch->name,
            ],
            'source' => $prescription->source->value,
            'examiner' => $prescription->examiner === null
                ? null
                : ['id' => $prescription->examiner->id, 'name' => $prescription->examiner->name],
            'recorded_by' => ['id' => $prescription->recorder->id, 'name' => $prescription->recorder->name],
            'doctor_name' => $prescription->doctor_name,
            'clinic_name' => $prescription->clinic_name,
            'issued_on' => $prescription->issued_on?->toDateString(),
            'examined_on' => $prescription->examined_on->toDateString(),
            'purpose' => $prescription->purpose,
            'recall_months' => $prescription->recall_months,
            'pd_binocular' => OpticalRules::format($prescription->pd_binocular),
            'notes' => $prescription->notes,
            'corrects_id' => $prescription->corrects_id,
            'corrects' => $prescription->corrects === null
                ? null
                : ['id' => $prescription->corrects->id, 'number' => $prescription->corrects->number],
            'corrected_by' => $prescription->correction === null
                ? null
                : ['id' => $prescription->correction->id, 'number' => $prescription->correction->number],
            'lines' => self::lines($prescription, $request),
            'attachments' => $prescription->attachments
                ->map(fn (PrescriptionAttachment $attachment): array => (new AttachmentResource($attachment))->toArray($request))
                ->values()
                ->all(),
            'created_at' => $prescription->created_at?->toIso8601String(),
        ];
    }

    /**
     * The short form of the customer's page: the latest card, and the PD baseline of the next one (the binocular PD
     * here, the monocular ones on the lines). Needs `lines`.
     *
     * @return array<string, mixed>
     */
    public static function summary(Prescription $prescription, Request $request): array
    {
        return [
            'id' => $prescription->id,
            'number' => $prescription->number,
            'examined_on' => $prescription->examined_on->toDateString(),
            'source' => $prescription->source->value,
            'purpose' => $prescription->purpose,
            'pd_binocular' => OpticalRules::format($prescription->pd_binocular),
            'lines' => self::lines($prescription, $request),
        ];
    }

    /** @return list<array<string, mixed>> */
    private static function lines(Prescription $prescription, Request $request): array
    {
        return $prescription->lines
            ->map(fn (PrescriptionLine $line): array => (new LineResource($line))->toArray($request))
            ->values()
            ->all();
    }
}
