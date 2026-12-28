<?php

declare(strict_types=1);

namespace App\Shared\Optics;

use Brick\Math\BigDecimal;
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
     * The value as text with the field's places, never "-0.00". It is never rounded: more places than the field has
     * throws.
     */
    public static function format(?string $value, string $field): ?string
    {
        return $value === null ? null : (string) BigDecimal::of($value)->toScale(self::spec($field)['places']);
    }
}
