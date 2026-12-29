<?php

declare(strict_types=1);

use App\Modules\Suppliers\Support\SpreadDiscount;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

/**
 * Σ cost × quantity, to the piaster.
 *
 * @param  list<array{qty: int, unit_cost: string}>  $lines
 * @param  list<string>  $costs
 */
function spreadValue(array $lines, array $costs): string
{
    $sum = BigDecimal::zero();

    foreach ($lines as $i => $line) {
        $sum = $sum->plus(BigDecimal::of($costs[$i])->multipliedBy($line['qty']));
    }

    return (string) $sum->toScale(2, RoundingMode::HalfUp);
}

it('adds up the lines to the piaster, each rounded half up', function () {
    expect(SpreadDiscount::subtotal([
        ['qty' => 3, 'unit_cost' => '10.005'],
        ['qty' => 1, 'unit_cost' => '0.004'],
        ['qty' => 2, 'unit_cost' => '7.50'],
    ]))->toBe('45.02');
});

it('leaves costs as they are without a discount', function () {
    $lines = [['qty' => 2, 'unit_cost' => '12.50'], ['qty' => 5, 'unit_cost' => '3.3333']];

    expect(SpreadDiscount::lines([['qty' => 2, 'unit_cost' => '12.50'], ['qty' => 1, 'unit_cost' => '7']], '0'))
        ->toBe(['12.5000', '7.0000'])
        ->and(spreadValue($lines, SpreadDiscount::lines($lines, '0')))->toBe(SpreadDiscount::subtotal($lines));
});

it('spreads 10.00 over three odd lines by value, to the piaster (Review Focus 3)', function () {
    $lines = [
        ['qty' => 7, 'unit_cost' => '13.37'],
        ['qty' => 3, 'unit_cost' => '9.99'],
        ['qty' => 11, 'unit_cost' => '0.73'],
    ];
    $costs = SpreadDiscount::lines($lines, '10.00');

    expect(SpreadDiscount::subtotal($lines))->toBe('131.59')
        ->and(spreadValue($lines, $costs))->toBe('121.59')
        ->and($costs)->each->toMatch('/^\d+\.\d{4}$/')
        // By value: the dearest line takes the largest share.
        ->and(bccomp(bcsub('13.37', $costs[0], 4), bcsub('9.99', $costs[1], 4), 4))->toBe(1);
});

it('lands on the piaster when the line with fewest units has at most 100', function (array $lines, string $discount) {
    $costs = SpreadDiscount::lines($lines, $discount);
    $target = bcsub(SpreadDiscount::subtotal($lines), $discount, 2);

    expect(spreadValue($lines, $costs))->toBe($target);

    foreach ($costs as $cost) {
        expect(bccomp($cost, '0', 4))->toBeGreaterThanOrEqual(0);
    }
})->with([
    'one line' => [[['qty' => 3, 'unit_cost' => '10']], '1.00'],
    'thirds' => [[['qty' => 1, 'unit_cost' => '1'], ['qty' => 1, 'unit_cost' => '1'], ['qty' => 1, 'unit_cost' => '1']], '1.00'],
    'large quantity last' => [[['qty' => 1, 'unit_cost' => '99.99'], ['qty' => 997, 'unit_cost' => '0.37']], '3.33'],
    'small quantity in the middle' => [
        [['qty' => 450, 'unit_cost' => '0.11'], ['qty' => 2, 'unit_cost' => '7.77'], ['qty' => 997, 'unit_cost' => '0.37']],
        '9.99',
    ],
    'four-place costs' => [[['qty' => 3, 'unit_cost' => '1.2345'], ['qty' => 7, 'unit_cost' => '0.0001']], '0.50'],
    'everything off' => [[['qty' => 2, 'unit_cost' => '5'], ['qty' => 1, 'unit_cost' => '10']], '20.00'],
]);

it('stays within quantity × 0.00005 when every line has many units', function () {
    $lines = [['qty' => 997, 'unit_cost' => '0.37'], ['qty' => 333, 'unit_cost' => '1.01']];
    $costs = SpreadDiscount::lines($lines, '7.77');
    $exact = bcadd(bcmul($costs[0], '997', 4), bcmul($costs[1], '333', 4), 4);
    $target = bcsub(SpreadDiscount::subtotal($lines), '7.77', 4);

    expect(abs((int) bcmul(bcsub($exact, $target, 4), '10000')))->toBeLessThanOrEqual((int) ceil(333 * 0.5));
});

it('gives the remainder to a line with a cost', function () {
    $costs = SpreadDiscount::lines([
        ['qty' => 3, 'unit_cost' => '10'],
        ['qty' => 1, 'unit_cost' => '0'],
    ], '1.00');

    expect($costs)->toBe(['9.6667', '0.0000'])
        ->and(spreadValue([['qty' => 3, 'unit_cost' => '10'], ['qty' => 1, 'unit_cost' => '0']], $costs))->toBe('29.00');
});

it('keeps free goods free', function () {
    expect(SpreadDiscount::lines([['qty' => 4, 'unit_cost' => '0']], '0'))->toBe(['0.0000']);
});

it('refuses a discount above the subtotal', function () {
    SpreadDiscount::lines([['qty' => 1, 'unit_cost' => '5']], '5.01');
})->throws(InvalidArgumentException::class);
