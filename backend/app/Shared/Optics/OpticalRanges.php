<?php

declare(strict_types=1);

namespace App\Shared\Optics;

use Brick\Math\BigDecimal;
use Closure;
use InvalidArgumentException;

/**
 * The range, step and decimal places of every optical value (Phase 1 spec §7.4), for prescriptions and lens variants.
 * The SPA keeps the same table in its `optical.ts`.
 */
final class OpticalRanges
{
    /** @var array<string, array{min: string, max: string, step: string, places: int}> */
    private const FIELDS = [
        'sph' => ['min' => '-30.00', 'max' => '30.00', 'step' => '0.25', 'places' => 2],
        'cyl' => ['min' => '-10.00', 'max' => '10.00', 'step' => '0.25', 'places' => 2],
        'axis' => ['min' => '1', 'max' => '180', 'step' => '1', 'places' => 0],
        'add' => ['min' => '0.50', 'max' => '4.00', 'step' => '0.25', 'places' => 2],
        'prism' => ['min' => '0.25', 'max' => '10.00', 'step' => '0.25', 'places' => 2],
        'pd' => ['min' => '20.0', 'max' => '40.0', 'step' => '0.5', 'places' => 1],
        'pd_binocular' => ['min' => '40.0', 'max' => '80.0', 'step' => '0.5', 'places' => 1],
        'height' => ['min' => '10.0', 'max' => '40.0', 'step' => '0.5', 'places' => 1],
        'bc' => ['min' => '7.00', 'max' => '10.00', 'step' => '0.05', 'places' => 2],
        'dia' => ['min' => '12.0', 'max' => '16.0', 'step' => '0.1', 'places' => 1],
    ];

    /** @return array{min: string, max: string, step: string, places: int} */
    public static function spec(string $field): array
    {
        return self::FIELDS[$field] ?? throw new InvalidArgumentException("Not an optical field: {$field}");
    }

    /**
     * Laravel rules for a value of this field: a number in range, on its step (`multiple_of` works in decimals, not
     * floats). Bounds are written as short as possible ("-30", "0.5"): a refusal sends them to the client as `params`.
     *
     * @return list<string>
     */
    public static function rules(string $field): array
    {
        ['min' => $min, 'max' => $max, 'step' => $step] = self::spec($field);
        $between = 'between:'.BigDecimal::of($min)->strippedOfTrailingZeros().','.BigDecimal::of($max)->strippedOfTrailingZeros();

        return ['numeric', $between, 'multiple_of:'.$step];
    }

    /** Refuses a zero (`not_zero`): no cylinder is said by leaving it out. */
    public static function notZero(): Closure
    {
        return static function (string $attribute, mixed $value, Closure $fail): void {
            if (is_numeric($value) && BigDecimal::of((string) $value)->isZero()) {
                $fail('not_zero');
            }
        };
    }

    /**
     * The value as text with the field's places, never "-0.00". It is never rounded: more places than the field has
     * throws.
     */
    public static function format(?string $value, string $field): ?string
    {
        return $value === null ? null : (string) BigDecimal::of($value)->toScale(self::spec($field)['places']);
    }
}
