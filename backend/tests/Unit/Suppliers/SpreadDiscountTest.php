<?php

declare(strict_types=1);

use App\Modules\Suppliers\Support\NetCost;
use App\Modules\Suppliers\Support\SpreadDiscount;
use Brick\Math\BigDecimal;

/**
 * Σ cost × quantity, exactly (the odd unit included).
 *
 * @param  list<array{qty: int, unit_cost: string}>  $lines
 * @param  list<NetCost>  $costs
 */
function spreadValue(array $lines, array $costs): string
{
    $sum = BigDecimal::zero();

    foreach ($lines as $i => $line) {
        $cost = $costs[$i];
        $sum = $sum->plus(BigDecimal::of($cost->unit)->multipliedBy($cost->regularUnits($line['qty'])));
        $sum = $cost->odd === null ? $sum : $sum->plus($cost->odd);
    }

    return (string) $sum;
}

/** @param  list<array{qty: int, unit_cost: string}>  $lines */
function expectExactSpread(array $lines, string $discount): void
{
    $costs = SpreadDiscount::lines($lines, $discount);
    $target = BigDecimal::of(SpreadDiscount::subtotal($lines))->minus($discount);

    expect(BigDecimal::of(spreadValue($lines, $costs))->isEqualTo($target))->toBeTrue(
        'Σ '.spreadValue($lines, $costs).' ≠ '.$target.' for '.json_encode([$lines, $discount]),
    );

    foreach ($costs as $cost) {
        expect($cost->unit)->toMatch('/^\d+\.\d{4}$/');
        expect(BigDecimal::of($cost->unit)->isNegative())->toBeFalse();

        if ($cost->odd !== null) {
            expect($cost->odd)->toMatch('/^\d+\.\d{4}$/')
                ->and(BigDecimal::of($cost->odd)->isGreaterThanOrEqualTo($cost->unit))->toBeTrue();
        }
    }
}

it('adds up the lines to the piaster, each rounded half up', function () {
    expect(SpreadDiscount::subtotal([
        ['qty' => 3, 'unit_cost' => '10.005'],
        ['qty' => 1, 'unit_cost' => '0.004'],
        ['qty' => 2, 'unit_cost' => '7.50'],
    ]))->toBe('45.02');
});

it('keeps two-place costs as they are without a discount', function () {
    expect(SpreadDiscount::lines([['qty' => 2, 'unit_cost' => '12.50'], ['qty' => 1, 'unit_cost' => '7']], '0'))
        ->toEqual([new NetCost('12.5000'), new NetCost('7.0000')]);
});

it('without a discount, brings four-place costs to the piaster-rounded subtotal exactly', function () {
    expectExactSpread([['qty' => 2, 'unit_cost' => '12.50'], ['qty' => 5, 'unit_cost' => '3.3333']], '0');
});

it('spreads 10.00 over three odd lines by value, exactly (Review Focus 3)', function () {
    $lines = [
        ['qty' => 7, 'unit_cost' => '13.37'],
        ['qty' => 3, 'unit_cost' => '9.99'],
        ['qty' => 11, 'unit_cost' => '0.73'],
    ];

    expect(SpreadDiscount::subtotal($lines))->toBe('131.59')
        ->and(spreadValue($lines, SpreadDiscount::lines($lines, '10.00')))->toBe('121.5900');
    expectExactSpread($lines, '10.00');
});

it('posts the remainder exactly with one odd unit on the line of largest value', function () {
    // Found in review: rounding the carrier per unit left 1,234.40 in stock against 1,234.43 owed.
    $costs = SpreadDiscount::lines([['qty' => 1000, 'unit_cost' => '1.2345']], '0.07');

    expect($costs)->toEqual([new NetCost('1.2344', '1.2644')]);
    expectExactSpread([['qty' => 1000, 'unit_cost' => '1.2345']], '0.07');
});

it('never leaves the carrier below zero (found in review: a 500 on a valid receipt)', function () {
    expectExactSpread([['qty' => 1000, 'unit_cost' => '1.00'], ['qty' => 1, 'unit_cost' => '0.01']], '0.04');
    // Rounding the other lines up would have taken more than everything.
    expectExactSpread([
        ['qty' => 10000, 'unit_cost' => '0.0001'], ['qty' => 10000, 'unit_cost' => '0.0001'], ['qty' => 10000, 'unit_cost' => '0.0001'],
    ], '1.50');
});

it('is exact for these', function (array $lines, string $discount) {
    expectExactSpread($lines, $discount);
})->with([
    'one line' => [[['qty' => 3, 'unit_cost' => '10']], '1.00'],
    'thirds' => [[['qty' => 1, 'unit_cost' => '1'], ['qty' => 1, 'unit_cost' => '1'], ['qty' => 1, 'unit_cost' => '1']], '1.00'],
    'large quantity' => [[['qty' => 1, 'unit_cost' => '99.99'], ['qty' => 997, 'unit_cost' => '0.37']], '3.33'],
    'four-place costs' => [[['qty' => 3, 'unit_cost' => '1.2345'], ['qty' => 7, 'unit_cost' => '0.0001']], '0.50'],
    'everything off' => [[['qty' => 2, 'unit_cost' => '5'], ['qty' => 1, 'unit_cost' => '10']], '20.00'],
    'a free line' => [[['qty' => 3, 'unit_cost' => '10'], ['qty' => 1, 'unit_cost' => '0']], '1.00'],
]);

it('is exact for many random receipts of many units', function () {
    mt_srand(20261229);

    for ($round = 0; $round < 300; $round++) {
        $lines = [];

        foreach (range(1, mt_rand(1, 6)) as $ignored) {
            $lines[] = ['qty' => mt_rand(1, 2000), 'unit_cost' => sprintf('%d.%04d', mt_rand(0, 500), mt_rand(0, 9999))];
        }

        $subtotal = SpreadDiscount::subtotal($lines);
        $discount = bcdiv(bcmul($subtotal, (string) mt_rand(0, 1000), 2), '1000', 2);
        expectExactSpread($lines, $discount);
    }
});

it('gives the largest line the remainder, the first of equals', function () {
    $costs = SpreadDiscount::lines([['qty' => 3, 'unit_cost' => '10'], ['qty' => 30, 'unit_cost' => '1']], '1.00');

    expect($costs[1]->odd)->toBeNull()
        ->and($costs[0])->toEqual(new NetCost('9.8336', '9.8338'));
});

it('keeps free goods free', function () {
    expect(SpreadDiscount::lines([['qty' => 4, 'unit_cost' => '0']], '0'))->toEqual([new NetCost('0.0000')]);
});

it('refuses a discount above the subtotal', function () {
    SpreadDiscount::lines([['qty' => 1, 'unit_cost' => '5']], '5.01');
})->throws(InvalidArgumentException::class);
