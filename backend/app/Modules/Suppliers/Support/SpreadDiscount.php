<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Support;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use InvalidArgumentException;
use LogicException;

/**
 * A receipt's arithmetic (spec §7.8). A line's total is quantity × unit cost to the piaster (half up); the subtotal is
 * their sum. The header discount is spread over the lines by value, tax left out: each line's cost per unit after the
 * discount, to 4 places, so that Σ cost × quantity = subtotal − discount. The rounding remainder goes, per unit, to the
 * line with a cost that has the fewest units (the last of those): where 4 places cannot hold it exactly, the total is off
 * by at most that quantity × 0.00005 — nothing at all for a line of one, under a piaster up to 100 units.
 */
final class SpreadDiscount
{
    private const PLACES = 4;

    /** @param  list<array{qty: int, unit_cost: string}>  $lines */
    public static function subtotal(array $lines): string
    {
        $sum = BigDecimal::zero();

        foreach ($lines as $line) {
            $sum = $sum->plus(self::lineTotal($line['qty'], $line['unit_cost']));
        }

        return (string) $sum->toScale(2);
    }

    public static function lineTotal(int $quantity, string $unitCost): string
    {
        return (string) BigDecimal::of($unitCost)->multipliedBy($quantity)->toScale(2, RoundingMode::HalfUp);
    }

    /**
     * @param  list<array{qty: int, unit_cost: string}>  $lines
     * @param  string  $discount  0 up to the subtotal
     * @return list<string> each line's cost per unit after the discount, 4 places, in the same order
     */
    public static function lines(array $lines, string $discount): array
    {
        $subtotal = BigDecimal::of(self::subtotal($lines));
        $off = BigDecimal::of($discount);

        if ($off->isNegative() || $off->isGreaterThan($subtotal)) {
            throw new InvalidArgumentException("A discount of {$discount} does not fit a subtotal of {$subtotal}.");
        }

        $target = $subtotal->minus($off);
        $exact = BigDecimal::zero();
        $carrier = null;

        foreach ($lines as $i => $line) {
            $value = BigDecimal::of($line['unit_cost'])->multipliedBy($line['qty']);
            $exact = $exact->plus($value);
            // The fewest units carry the remainder with the least rounding.
            if (! $value->isZero() && ($carrier === null || $line['qty'] <= $lines[$carrier]['qty'])) {
                $carrier = $i;
            }
        }

        // Nothing has a cost: nothing to spread (the discount can only be zero).
        if ($carrier === null) {
            return array_map(static fn (array $line): string => (string) BigDecimal::of($line['unit_cost'])->toScale(self::PLACES), $lines);
        }

        $costs = [];
        $spent = BigDecimal::zero();

        foreach ($lines as $i => $line) {
            if ($i === $carrier) {
                continue;
            }

            $cost = BigDecimal::of($line['unit_cost'])->multipliedBy($target)->dividedBy($exact, self::PLACES, RoundingMode::HalfUp);
            $costs[$i] = $cost;
            $spent = $spent->plus($cost->multipliedBy($line['qty']));
        }

        $rest = $target->minus($spent);

        if ($rest->isNegative()) {
            throw new LogicException('The discount spread left a line below zero.');
        }

        $costs[$carrier] = $rest->dividedBy($lines[$carrier]['qty'], self::PLACES, RoundingMode::HalfUp);
        ksort($costs);

        return array_values(array_map(static fn (BigDecimal $cost): string => (string) $cost, $costs));
    }
}
