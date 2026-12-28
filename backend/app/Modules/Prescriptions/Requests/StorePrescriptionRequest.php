<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Requests;

use App\Modules\Prescriptions\Data\LineData;
use App\Modules\Prescriptions\Data\PrescriptionData;
use App\Modules\Prescriptions\Enums\Eye;
use App\Modules\Prescriptions\Enums\LineKind;
use App\Modules\Prescriptions\Enums\PrismBase;
use App\Modules\Prescriptions\Enums\Purpose;
use App\Modules\Prescriptions\Enums\Source;
use App\Modules\Prescriptions\Models\Prescription;
use App\Modules\Prescriptions\Queries\ListExaminers;
use App\Modules\Prescriptions\Support\OpticalRules;
use App\Shared\Branching\CurrentBranch;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * A prescription to record for the route's customer, or to replace the route's prescription with (a correction): the
 * same body for both.
 *
 * In-shop exams name an examiner allowed in the current branch (`examiner_not_eligible`); outside prescriptions name
 * the doctor. Lines follow OpticalRules, one per eye and kind (`distinct`), at least one (`lines_required`), with a
 * contact line for the contact purpose (`contact_line_required`) and a spectacle line for the others
 * (`spectacle_line_required`), and no line of a kind no purpose asks for (`line_kind_mismatch`); ADD on glasses only
 * for near, intermediate or progressive, on contact lenses only for the contact purpose (multifocal lenses,
 * `add_not_allowed`); both monocular PDs (else `pd_incomplete`) or a binocular one (not both: `pd_conflict`), or none.
 * The exam date defaults to the issue date of an outside prescription, else today in Cairo; neither may be in the
 * future, nor the exam before the issue. `attachment_ids` are uploads sent from the form with `pending` (checked by
 * LinkAttachments when saving).
 *
 * A correction may keep the original's examiner even if they could no longer be named (deactivated, moved, no longer
 * examining, or the correction is made in another branch); naming someone else is checked as usual.
 */
final class StorePrescriptionRequest extends FormRequest
{
    public function authorize(): bool
    {
        $original = $this->route('prescription');

        return $original instanceof Prescription
            ? $this->user()->can('correct', $original)
            : $this->user()->can('create', Prescription::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        $today = self::today()->toDateString();
        $rules = [
            'source' => ['required', Rule::in(array_column(Source::cases(), 'value'))],
            'examiner_id' => ['nullable', 'required_if:source,in_shop', 'prohibited_if:source,external', 'string'],
            'doctor_name' => ['nullable', 'required_if:source,external', 'prohibited_if:source,in_shop', 'string', 'max:120'],
            'clinic_name' => ['nullable', 'prohibited_if:source,in_shop', 'string', 'max:120'],
            'issued_on' => ['nullable', 'prohibited_if:source,in_shop', 'date_format:Y-m-d', "before_or_equal:{$today}"],
            'examined_on' => [
                'nullable', 'date_format:Y-m-d', "before_or_equal:{$today}",
                ...(is_string($this->input('issued_on')) ? ['after_or_equal:issued_on'] : []),
            ],
            'purpose' => ['required', 'array'],
            'purpose.*' => ['required', 'string', 'distinct', Rule::in(array_column(Purpose::cases(), 'value'))],
            'recall_months' => ['nullable', 'integer', 'between:1,60'],
            'pd_binocular' => OpticalRules::binocularPdRules(),
            'notes' => ['nullable', 'string', 'max:2000'],
            'attachment_ids' => ['nullable', 'array'],
            'attachment_ids.*' => ['required', 'string', 'distinct'],
            'lines' => ['nullable', 'array', 'max:4'],
            'lines.*' => ['array'],
            'lines.*.eye' => ['required', 'string', Rule::in(array_column(Eye::cases(), 'value'))],
            'lines.*.kind' => ['required', 'string', Rule::in(array_column(LineKind::cases(), 'value'))],
        ];

        foreach ($this->lines() as $i => $line) {
            $kind = LineKind::tryFrom(is_string($line['kind'] ?? null) ? $line['kind'] : '');

            if ($kind !== null) {
                $rules = [...$rules, ...OpticalRules::lineRules("lines.{$i}.", $kind)];
            }
        }

        return $rules;
    }

    /** @return list<callable(Validator): void> */
    public function after(): array
    {
        return [
            fn (Validator $validator) => $this->checkLines($validator),
            fn (Validator $validator) => $this->checkExaminer($validator),
        ];
    }

    public function prescriptionData(): PrescriptionData
    {
        $source = Source::from($this->validated('source'));
        $issuedOn = $this->validatedDate('issued_on');
        $purposes = array_map(Purpose::from(...), $this->validated('purpose'));
        $recall = $this->validated('recall_months');

        return new PrescriptionData(
            source: $source,
            examinerId: $source === Source::InShop ? $this->validated('examiner_id') : null,
            doctorName: $this->validated('doctor_name'),
            clinicName: $this->validated('clinic_name'),
            issuedOn: $issuedOn,
            examinedOn: $this->validatedDate('examined_on') ?? $issuedOn ?? self::today(),
            purpose: array_values(array_filter(Purpose::cases(), fn (Purpose $purpose): bool => in_array($purpose, $purposes, true))),
            recallMonths: $recall === null ? Prescription::DEFAULT_RECALL_MONTHS : (int) $recall,
            pdBinocular: self::decimal($this->validated('pd_binocular')),
            notes: $this->validated('notes'),
            lines: array_map(fn (array $line): LineData => new LineData(
                eye: Eye::from($line['eye']),
                kind: LineKind::from($line['kind']),
                sph: (string) self::decimal($line['sph']),
                cyl: self::decimal($line['cyl'] ?? null),
                axis: isset($line['axis']) ? (int) $line['axis'] : null,
                add: self::decimal($line['add'] ?? null),
                prism: self::decimal($line['prism'] ?? null),
                prismBase: isset($line['prism_base']) ? PrismBase::from($line['prism_base']) : null,
                va: $line['va'] ?? null,
                pd: self::decimal($line['pd'] ?? null),
                height: self::decimal($line['height'] ?? null),
                bc: self::decimal($line['bc'] ?? null),
                dia: self::decimal($line['dia'] ?? null),
                brand: $line['brand'] ?? null,
            ), array_values($this->validated('lines'))),
            attachmentIds: array_values($this->validated('attachment_ids') ?? []),
        );
    }

    private function checkLines(Validator $validator): void
    {
        $lines = $this->lines();

        if ($lines === []) {
            $validator->errors()->add('lines', 'lines_required');

            return;
        }

        $purposes = array_filter(array_map(
            fn (mixed $value): ?Purpose => is_string($value) ? Purpose::tryFrom($value) : null,
            (array) $this->input('purpose', []),
        ));
        $seen = [];
        $kinds = [];
        $pdEyes = [];
        $wantsSpectacle = array_filter($purposes, fn (Purpose $purpose): bool => $purpose->isSpectacle()) !== [];
        $wantsContact = in_array(Purpose::Contact, $purposes, true);

        foreach ($lines as $i => $line) {
            $key = json_encode([$line['eye'] ?? null, $line['kind'] ?? null]);
            if (isset($seen[$key])) {
                $validator->errors()->add("lines.{$i}.eye", 'distinct');
            }
            $seen[$key] = true;
            $kinds[] = $line['kind'] ?? null;

            $lineKind = LineKind::tryFrom(is_string($line['kind'] ?? null) ? $line['kind'] : '');
            if (self::given($line['add'] ?? null) && $lineKind !== null
                && ! array_filter($purposes, fn (Purpose $purpose): bool => $purpose->allowsAdd($lineKind))) {
                $validator->errors()->add("lines.{$i}.add", 'add_not_allowed');
            }

            if (self::given($line['pd'] ?? null)) {
                $pdEyes[] = $line['eye'] ?? null;
            }

            // Left to the purpose rules when no purpose is valid.
            $kind = $line['kind'] ?? null;
            if ($purposes !== [] && (
                ($kind === LineKind::Contact->value && ! $wantsContact) || ($kind === LineKind::Spectacle->value && ! $wantsSpectacle)
            )) {
                $validator->errors()->add("lines.{$i}.kind", 'line_kind_mismatch');
            }
        }

        // Each once, however many lines carry a PD.
        if ($pdEyes !== [] && self::given($this->input('pd_binocular'))) {
            $validator->errors()->add('pd_binocular', 'pd_conflict');
        } elseif ($pdEyes !== [] && array_diff([Eye::Od->value, Eye::Os->value], $pdEyes) !== []) {
            $validator->errors()->add('lines', 'pd_incomplete');
        }

        if ($wantsContact && ! in_array(LineKind::Contact->value, $kinds, true)) {
            $validator->errors()->add('lines', 'contact_line_required');
        }

        if ($wantsSpectacle && ! in_array(LineKind::Spectacle->value, $kinds, true)) {
            $validator->errors()->add('lines', 'spectacle_line_required');
        }
    }

    private function checkExaminer(Validator $validator): void
    {
        $examiner = $this->input('examiner_id');

        if ($this->input('source') !== Source::InShop->value || ! is_string($examiner) || $validator->errors()->has('examiner_id')) {
            return;
        }

        $original = $this->route('prescription');
        if ($original instanceof Prescription && $original->examiner_id === $examiner) {
            return;
        }

        if (! app(ListExaminers::class)->includes(app(CurrentBranch::class)->id(), $examiner)) {
            $validator->errors()->add('examiner_id', 'examiner_not_eligible');
        }
    }

    /**
     * The lines sent, as arrays; anything else in the list is left to the rules.
     *
     * @return array<int|string, array<string, mixed>>
     */
    private function lines(): array
    {
        $lines = $this->input('lines');

        return is_array($lines) ? array_filter($lines, 'is_array') : [];
    }

    private function validatedDate(string $field): ?CarbonImmutable
    {
        $value = $this->validated($field);

        return $value === null ? null : CarbonImmutable::createFromFormat('!Y-m-d', $value, 'Africa/Cairo');
    }

    /** A validated number as decimal text: JSON numbers arrive as int or float. */
    private static function decimal(mixed $value): ?string
    {
        return $value === null ? null : (string) $value;
    }

    private static function given(mixed $value): bool
    {
        return $value !== null && $value !== '';
    }

    private static function today(): CarbonImmutable
    {
        return CarbonImmutable::now('Africa/Cairo')->startOfDay();
    }
}
