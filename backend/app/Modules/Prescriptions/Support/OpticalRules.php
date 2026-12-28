<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Support;

use App\Modules\Prescriptions\Enums\LineKind;
use App\Modules\Prescriptions\Enums\PrismBase;
use App\Shared\Optics\OpticalRanges;
use Brick\Math\BigDecimal;
use Closure;
use Illuminate\Validation\Rule;

/**
 * The optical ranges and steps of spec §7.4 (the values are in `OpticalRanges`), as Laravel rules, and how stored values
 * are written out. Steps are checked exactly (`multiple_of` works in decimals, not floats).
 *
 * | Field    | Range            | Step                                      |
 * |----------|------------------|-------------------------------------------|
 * | SPH      | −30.00 … +30.00  | 0.25, required on every line (plano 0.00) |
 * | CYL      | −10.00 … +10.00  | 0.25, never 0                             |
 * | AXIS     | 1 … 180          | integer; required with CYL, refused without |
 * | ADD      | +0.50 … +4.00    | 0.25                                      |
 * | Prism    | 0.25 … 10.00     | 0.25; base required with it, refused without |
 * | PD mono  | 20.0 … 40.0      | 0.5                                       |
 * | PD bino  | 40.0 … 80.0      | 0.5                                       |
 * | Height   | 10.0 … 40.0      | 0.5                                       |
 * | BC       | 7.00 … 10.00     | 0.05                                      |
 * | DIA      | 12.0 … 16.0      | 0.1                                       |
 *
 * Prism, VA, monocular PD and height belong to glasses; BC, DIA and brand to contact lenses; ADD to both (multifocal
 * contact lenses). A field of the other kind is refused (`prohibited`).
 */
final class OpticalRules
{
    private const SPECTACLE_ONLY = ['prism', 'prism_base', 'va', 'pd', 'height'];

    private const CONTACT_ONLY = ['bc', 'dia', 'brand'];

    /**
     * The rules of one line, its fields under `$prefix` (e.g. "lines.0.").
     *
     * @return array<string, list<mixed>>
     */
    public static function lineRules(string $prefix, LineKind $kind): array
    {
        $rules = [
            'sph' => ['required', ...self::value('sph')],
            'cyl' => ['nullable', ...self::value('cyl'), self::notZero()],
            'axis' => ['nullable', "required_with:{$prefix}cyl", "prohibited_if:{$prefix}cyl,null", 'integer', self::between('axis')],
            'add' => ['nullable', ...self::value('add')],
            'prism' => ['nullable', ...self::value('prism')],
            'prism_base' => [
                'nullable', "required_with:{$prefix}prism", "prohibited_if:{$prefix}prism,null",
                Rule::in(array_column(PrismBase::cases(), 'value')),
            ],
            'va' => ['nullable', 'string', 'max:10'],
            'pd' => ['nullable', ...self::value('pd')],
            'height' => ['nullable', ...self::value('height')],
            'bc' => ['nullable', ...self::value('bc')],
            'dia' => ['nullable', ...self::value('dia')],
            'brand' => ['nullable', 'string', 'max:80'],
        ];

        foreach ($kind === LineKind::Spectacle ? self::CONTACT_ONLY : self::SPECTACLE_ONLY as $field) {
            $rules[$field] = ['prohibited'];
        }

        $prefixed = [];
        foreach ($rules as $field => $fieldRules) {
            $prefixed[$prefix.$field] = $fieldRules;
        }

        return $prefixed;
    }

    /** @return list<string> */
    public static function binocularPdRules(): array
    {
        return ['nullable', ...self::value('pd_binocular')];
    }

    /** A stored decimal as text, keeping its places; never "-0.00". */
    public static function format(?string $value): ?string
    {
        return $value === null ? null : (string) BigDecimal::of($value);
    }

    /** @return list<string> */
    private static function value(string $field): array
    {
        return ['numeric', self::between($field), 'multiple_of:'.OpticalRanges::spec($field)['step']];
    }

    /** Bounds written as short as possible ("-30", "0.5"): a refusal sends them to the client as `params`. */
    private static function between(string $field): string
    {
        ['min' => $min, 'max' => $max] = OpticalRanges::spec($field);

        return 'between:'.BigDecimal::of($min)->strippedOfTrailingZeros().','.BigDecimal::of($max)->strippedOfTrailingZeros();
    }

    private static function notZero(): Closure
    {
        return static function (string $attribute, mixed $value, Closure $fail): void {
            if (is_numeric($value) && BigDecimal::of((string) $value)->isZero()) {
                $fail('not_zero');
            }
        };
    }
}
