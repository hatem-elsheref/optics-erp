<?php

declare(strict_types=1);

namespace App\Modules\Sales\Support;

use App\Modules\Sales\Data\PricedInvoice;
use App\Modules\Sales\Data\PricedLine;
use Brick\Math\BigDecimal;
use Brick\Math\Exception\MathException;
use Brick\Math\RoundingMode;
use InvalidArgumentException;

/**
 * An invoice's arithmetic (phase 3 spec §6.3, Global Constraints). Prices include VAT. A line's gross is unit price ×
 * quantity; the header discount is spread over the lines by value, exactly to the piaster, as goods receipts spread
 * theirs (Suppliers\Support\SpreadDiscount):
 * - every line but the carrier (the line of the largest gross; ties: the first) takes gross × discount / subtotal,
 *   rounded down to the piaster;
 * - the carrier takes the remainder. When nearly everything is off, that remainder can be more than the carrier is
 *   worth (the others' rounding left each a piaster): the carrier then takes all of its gross and what it cannot carry
 *   goes to the others in order, each up to its own gross. So no share is negative and no line is below zero.
 * A line's VAT = net × rate / (100 + rate), half up to the piaster; the invoice's VAT is the sum of its lines'.
 */
final class PriceInvoice
{
    private const MONEY = '/^\d{1,12}(\.\d{1,2})?$/D';

    /**
     * @param  list<array{key: int, unitPrice: string, quantity: int, vatRate: string}>  $lines  at least one
     * @param  string  $discount  0 up to the subtotal, at most 2 places
     *
     * @throws InvalidArgumentException a discount above the subtotal, or a line that cannot be priced
     */
    public static function handle(array $lines, string $discount): PricedInvoice
    {
        if ($lines === []) {
            throw new InvalidArgumentException('An invoice needs at least one line.');
        }

        $off = self::money($discount, 'discount');
        $gross = array_map(self::gross(...), $lines);
        $subtotal = BigDecimal::zero()->toScale(2);

        foreach ($gross as $value) {
            $subtotal = $subtotal->plus($value);
        }

        if ($off->isGreaterThan($subtotal)) {
            throw new InvalidArgumentException("A discount of {$discount} does not fit a subtotal of {$subtotal}.");
        }

        $shares = self::shares($gross, $subtotal, $off);
        $priced = [];
        $vat = BigDecimal::zero()->toScale(2);

        foreach ($lines as $i => $line) {
            $net = $gross[$i]->minus($shares[$i]);
            $rate = self::rate($line['vatRate']);
            $lineVat = $net->multipliedBy($rate)->dividedBy($rate->plus(100), 2, RoundingMode::HalfUp);
            $vat = $vat->plus($lineVat);
            $priced[] = new PricedLine($line['key'], (string) $gross[$i], (string) $shares[$i], (string) $net, (string) $lineVat);
        }

        return new PricedInvoice((string) $subtotal, (string) $off, (string) $vat, (string) $subtotal->minus($off), $priced);
    }

    /**
     * @param  list<BigDecimal>  $gross
     * @return list<BigDecimal> one share per line, 2 places, Σ = discount, each 0 up to its line's gross
     */
    private static function shares(array $gross, BigDecimal $subtotal, BigDecimal $off): array
    {
        $none = array_map(static fn (): BigDecimal => BigDecimal::zero()->toScale(2), $gross);

        if ($off->isZero()) {
            return $none;
        }

        $carrier = 0;

        foreach ($gross as $i => $value) {
            $carrier = $value->isGreaterThan($gross[$carrier]) ? $i : $carrier;
        }

        $shares = $none;
        $spent = BigDecimal::zero();

        foreach ($gross as $i => $value) {
            if ($i !== $carrier) {
                $shares[$i] = $value->multipliedBy($off)->dividedBy($subtotal, 2, RoundingMode::Down);
                $spent = $spent->plus($shares[$i]);
            }
        }

        $rest = $off->minus($spent);
        $shares[$carrier] = BigDecimal::min($rest, $gross[$carrier]);
        $over = $rest->minus($shares[$carrier]);

        // Only when nearly everything is off: what the carrier cannot carry fits in the others' room (Σ gross ≥ discount).
        foreach ($gross as $i => $value) {
            if ($over->isZero()) {
                break;
            }

            $more = BigDecimal::min($over, $value->minus($shares[$i]));
            $shares[$i] = $shares[$i]->plus($more);
            $over = $over->minus($more);
        }

        return $shares;
    }

    /** @param  array{key: int, unitPrice: string, quantity: int, vatRate: string}  $line */
    private static function gross(array $line): BigDecimal
    {
        if ($line['quantity'] < 1) {
            throw new InvalidArgumentException("Cannot sell {$line['quantity']} of line {$line['key']}.");
        }

        return self::money($line['unitPrice'], 'unit price')->multipliedBy($line['quantity']);
    }

    /** A non-negative amount of at most 2 places, at 2 places. */
    private static function money(string $value, string $what): BigDecimal
    {
        if (preg_match(self::MONEY, $value) !== 1) {
            throw new InvalidArgumentException("Not a {$what}: {$value}.");
        }

        return BigDecimal::of($value)->toScale(2);
    }

    private static function rate(string $value): BigDecimal
    {
        try {
            $rate = BigDecimal::of($value);
        } catch (MathException) {
            throw new InvalidArgumentException("Not a VAT rate: {$value}.");
        }

        if ($rate->isNegative()) {
            throw new InvalidArgumentException("Not a VAT rate: {$value}.");
        }

        return $rate;
    }
}
