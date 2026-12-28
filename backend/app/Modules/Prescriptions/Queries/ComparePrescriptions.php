<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Queries;

use App\Modules\Prescriptions\Enums\Eye;
use App\Modules\Prescriptions\Enums\LineKind;
use App\Modules\Prescriptions\Models\Prescription;
use App\Modules\Prescriptions\Models\PrescriptionLine;
use Brick\Math\BigDecimal;
use Illuminate\Database\Eloquent\ModelNotFoundException;

/**
 * Two prescriptions side by side, and per eye and kind how each value moved from `a` to `b`: SPH, CYL and ADD as
 * fixed-decimal strings ("-1.25", "0.00"), AXIS as whole degrees the short way round the 180° clock ("20" from 170 to
 * 10, never "-160"). A value missing on either side gives null.
 */
final class ComparePrescriptions
{
    private const VALUES = ['sph', 'cyl', 'add'];

    /** @return array{a: Prescription, b: Prescription, deltas: array<string, array<string, array<string, string|null>>>} */
    public function handle(string $aId, string $bId): array
    {
        $loaded = CustomerPrescriptions::withListed(Prescription::query())->whereKey([$aId, $bId])->get()->keyBy('id');
        $a = $loaded->get($aId) ?? throw (new ModelNotFoundException)->setModel(Prescription::class, [$aId]);
        $b = $loaded->get($bId) ?? throw (new ModelNotFoundException)->setModel(Prescription::class, [$bId]);

        $deltas = [];
        foreach (Eye::cases() as $eye) {
            foreach (LineKind::cases() as $kind) {
                $deltas[$eye->value][$kind->value] = self::delta(self::line($a, $eye, $kind), self::line($b, $eye, $kind));
            }
        }

        return ['a' => $a, 'b' => $b, 'deltas' => $deltas];
    }

    private static function line(Prescription $prescription, Eye $eye, LineKind $kind): ?PrescriptionLine
    {
        return $prescription->lines->first(fn (PrescriptionLine $line): bool => $line->eye === $eye && $line->kind === $kind);
    }

    /** @return array<string, string|null> */
    private static function delta(?PrescriptionLine $from, ?PrescriptionLine $to): array
    {
        $delta = [];
        foreach (self::VALUES as $value) {
            $old = $from?->getAttribute($value);
            $new = $to?->getAttribute($value);
            $delta[$value] = $old === null || $new === null ? null : (string) BigDecimal::of($new)->minus($old);
        }

        $delta['axis'] = $from?->axis === null || $to?->axis === null ? null : (string) self::axisTurn($from->axis, $to->axis);

        return ['sph' => $delta['sph'], 'cyl' => $delta['cyl'], 'axis' => $delta['axis'], 'add' => $delta['add']];
    }

    /** The shortest signed turn from one axis to another, in (-90, 90]. */
    private static function axisTurn(int $from, int $to): int
    {
        $turn = (($to - $from) % 180 + 180) % 180;

        return $turn > 90 ? $turn - 180 : $turn;
    }
}
