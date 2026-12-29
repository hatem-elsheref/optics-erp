<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Support;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use InvalidArgumentException;
use LogicException;

/**
 * A receipt's arithmetic (spec §7.8). A line's total is quantity × unit cost to the piaster (half up); the subtotal is
 * their sum. The header discount is spread over the lines by value, tax left out, so that what comes into stock is worth
 * exactly subtotal − discount:
 * - every line but the carrier (the line of the largest value; ties: the first) costs its share per unit, to 4 places,
 *   rounded down — so the others never take more than their share and the carrier's remainder is never below zero;
 * - the carrier takes the remainder exactly: its units at the remainder per unit rounded down to 4 places, and, when
 *   that leaves something over, one odd unit at whatever is left (always ≥ the others' unit cost).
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
     * @return list<NetCost> one per line, in the same order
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
        $largest = BigDecimal::zero();

        foreach ($lines as $i => $line) {
            $value = BigDecimal::of($line['unit_cost'])->multipliedBy($line['qty']);
            $exact = $exact->plus($value);

            if ($value->isGreaterThan($largest)) {
                [$carrier, $largest] = [$i, $value];
            }
        }

        // Nothing has a cost: nothing to spread (the discount and the subtotal are both zero).
        if ($carrier === null) {
            return array_map(static fn (): NetCost => new NetCost('0.0000'), $lines);
        }

        $costs = [];
        $spent = BigDecimal::zero();

        foreach ($lines as $i => $line) {
            if ($i !== $carrier) {
                $cost = BigDecimal::of($line['unit_cost'])->multipliedBy($target)->dividedBy($exact, self::PLACES, RoundingMode::Down);
                $costs[$i] = new NetCost((string) $cost);
                $spent = $spent->plus($cost->multipliedBy($line['qty']));
            }
        }

        $costs[$carrier] = self::remainder($target->minus($spent), $lines[$carrier]['qty']);
        ksort($costs);

        return array_values($costs);
    }

    /** `rest` over `quantity` units exactly: all at one cost, or all but one at it and one odd unit. */
    private static function remainder(BigDecimal $rest, int $quantity): NetCost
    {
        if ($rest->isNegative()) {
            throw new LogicException('The discount spread left the carrying line below zero.');
        }

        $unit = $rest->dividedBy($quantity, self::PLACES, RoundingMode::Down);
        $odd = $rest->minus($unit->multipliedBy($quantity - 1));

        return $odd->isEqualTo($unit)
            ? new NetCost((string) $unit)
            : new NetCost((string) $unit, (string) $odd->toScale(self::PLACES));
    }
}
