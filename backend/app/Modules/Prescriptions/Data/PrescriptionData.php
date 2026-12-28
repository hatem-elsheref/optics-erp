<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Data;

use App\Modules\Prescriptions\Enums\Purpose;
use App\Modules\Prescriptions\Enums\Source;
use Carbon\CarbonImmutable;

/** A prescription as the form sends it, validated, defaults applied (exam date, recall). */
final readonly class PrescriptionData
{
    /**
     * @param  list<Purpose>  $purpose  each once, in Purpose's order
     * @param  list<LineData>  $lines
     * @param  list<string>  $attachmentIds  pending uploads of the customer to link
     */
    public function __construct(
        public Source $source,
        public ?string $examinerId,
        public ?string $doctorName,
        public ?string $clinicName,
        public ?CarbonImmutable $issuedOn,
        public CarbonImmutable $examinedOn,
        public array $purpose,
        public int $recallMonths,
        public ?string $pdBinocular,
        public ?string $notes,
        public array $lines,
        public array $attachmentIds = [],
    ) {}

    /** @return array<string, mixed> the header's columns */
    public function attributes(): array
    {
        return [
            'source' => $this->source,
            'examiner_id' => $this->examinerId,
            'doctor_name' => $this->doctorName,
            'clinic_name' => $this->clinicName,
            'issued_on' => $this->issuedOn?->toDateString(),
            'examined_on' => $this->examinedOn->toDateString(),
            'purpose' => array_map(fn (Purpose $purpose): string => $purpose->value, $this->purpose),
            'recall_months' => $this->recallMonths,
            'pd_binocular' => $this->pdBinocular,
            'notes' => $this->notes,
        ];
    }
}
