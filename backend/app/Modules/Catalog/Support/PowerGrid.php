<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Support;

use App\Shared\Optics\OpticalRanges;
use Brick\Math\BigDecimal;

/**
 * Every power between two spheres and two cylinders, in quarter steps, ends included, whichever way round they are
 * given. A cylinder of 0.00 means none: it has no axis. One axis, add, base curve and diameter go on every entry.
 */
final class PowerGrid
{
    /**
     * @param  array<string, string|null>  $spec  validated: sph_from, sph_to; optional cyl_from and cyl_to (both or
     *                                            neither), axis (needed with a cylinder), add, bc, dia
     * @return list<array{sph: string, cyl: string|null, axis: string|null, add: string|null, bc: string|null, dia: string|null}>
     */
    public static function expand(array $spec): array
    {
        $cylinders = isset($spec['cyl_from'], $spec['cyl_to']) ? self::quarters($spec['cyl_from'], $spec['cyl_to']) : [0];
        $same = [];

        foreach (['add', 'bc', 'dia'] as $field) {
            $same[$field] = OpticalRanges::format($spec[$field] ?? null, $field);
        }

        $entries = [];

        foreach (self::quarters((string) $spec['sph_from'], (string) $spec['sph_to']) as $sph) {
            foreach ($cylinders as $cyl) {
                $entries[] = [
                    'sph' => self::power($sph),
                    'cyl' => $cyl === 0 ? null : self::power($cyl),
                    'axis' => $cyl === 0 ? null : OpticalRanges::format($spec['axis'] ?? null, 'axis'),
                    ...$same,
                ];
            }
        }

        return $entries;
    }

    /** @return list<int> the range as whole quarter dioptres, lowest first */
    private static function quarters(string $from, string $to): array
    {
        $ends = [BigDecimal::of($from)->multipliedBy(4)->toInt(), BigDecimal::of($to)->multipliedBy(4)->toInt()];

        return range(min($ends), max($ends));
    }

    private static function power(int $quarters): string
    {
        return (string) BigDecimal::ofUnscaledValue($quarters * 25, 2);
    }
}
