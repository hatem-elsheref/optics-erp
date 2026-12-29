<?php

declare(strict_types=1);

use App\Modules\Sales\Data\PricedInvoice;
use App\Modules\Sales\Data\PricedLine;
use App\Modules\Sales\Support\PriceInvoice;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

/**
 * Σ of one field over the lines, exactly.
 *
 * @param  'gross'|'discountShare'|'netTotal'|'vat'  $field
 */
function pricedSum(PricedInvoice $invoice, string $field): string
{
    return (string) array_reduce(
        $invoice->lines,
        static fn (BigDecimal $sum, PricedLine $line): BigDecimal => $sum->plus($line->{$field}),
        BigDecimal::zero()->toScale(2),
    );
}

it('spreads the header discount by value, the largest line taking the remainder, and extracts VAT', function () {
    $priced = PriceInvoice::handle([
        ['key' => 0, 'unitPrice' => '1450.00', 'quantity' => 1, 'vatRate' => '14.00'],
        ['key' => 1, 'unitPrice' => '120.00', 'quantity' => 2, 'vatRate' => '0.00'],
    ], '150.00');

    expect($priced->subtotal)->toBe('1690.00')
        ->and($priced->discount)->toBe('150.00')
        ->and($priced->total)->toBe('1540.00')
        ->and($priced->vat)->toBe('162.26')
        ->and($priced->lines)->toEqual([
            new PricedLine(key: 0, gross: '1450.00', discountShare: '128.70', netTotal: '1321.30', vat: '162.26'),
            new PricedLine(key: 1, gross: '240.00', discountShare: '21.30', netTotal: '218.70', vat: '0.00'),
        ]);
});

it('gives every line a zero share without a discount', function () {
    $priced = PriceInvoice::handle([
        ['key' => 7, 'unitPrice' => '99.99', 'quantity' => 3, 'vatRate' => '14.00'],
        ['key' => 9, 'unitPrice' => '10.00', 'quantity' => 1, 'vatRate' => '5.00'],
    ], '0');

    expect($priced->discount)->toBe('0.00')
        ->and(array_map(static fn (PricedLine $line): string => $line->discountShare, $priced->lines))->toBe(['0.00', '0.00'])
        ->and($priced->lines[0]->netTotal)->toBe('299.97')
        // 299.97 × 14 / 114 = 36.8384… ; 10.00 × 5 / 105 = 0.4761…
        ->and($priced->lines[0]->vat)->toBe('36.84')
        ->and($priced->lines[1]->vat)->toBe('0.48')
        ->and($priced->vat)->toBe('37.32')
        ->and($priced->total)->toBe('309.97')
        ->and($priced->lines[0]->key)->toBe(7);
});

it('gives the remainder to the first of equally large lines', function () {
    $priced = PriceInvoice::handle([
        ['key' => 0, 'unitPrice' => '10.00', 'quantity' => 1, 'vatRate' => '0'],
        ['key' => 1, 'unitPrice' => '10.00', 'quantity' => 1, 'vatRate' => '0'],
        ['key' => 2, 'unitPrice' => '10.00', 'quantity' => 1, 'vatRate' => '0'],
    ], '1.00');

    expect(array_map(static fn (PricedLine $line): string => $line->discountShare, $priced->lines))
        ->toBe(['0.34', '0.33', '0.33']);
});

it('never takes a line below zero when nearly everything is off', function () {
    // Rounding the others' shares down leaves each of them 0.01: the largest line cannot carry −0.01 more, so what it
    // cannot carry goes back to the others, each within its own value.
    $priced = PriceInvoice::handle([
        ['key' => 0, 'unitPrice' => '100.00', 'quantity' => 1, 'vatRate' => '14'],
        ['key' => 1, 'unitPrice' => '99.99', 'quantity' => 1, 'vatRate' => '14'],
        ['key' => 2, 'unitPrice' => '99.99', 'quantity' => 1, 'vatRate' => '14'],
    ], '299.97');

    expect($priced->total)->toBe('0.01')
        ->and(pricedSum($priced, 'netTotal'))->toBe('0.01')
        ->and(pricedSum($priced, 'discountShare'))->toBe('299.97');

    foreach ($priced->lines as $line) {
        expect(BigDecimal::of($line->netTotal)->isNegative())->toBeFalse()
            ->and(BigDecimal::of($line->discountShare)->isNegative())->toBeFalse();
    }
});

it('takes everything off when the discount is the subtotal', function () {
    $priced = PriceInvoice::handle([
        ['key' => 0, 'unitPrice' => '5.00', 'quantity' => 2, 'vatRate' => '14'],
        ['key' => 1, 'unitPrice' => '10.00', 'quantity' => 1, 'vatRate' => '14'],
    ], '20.00');

    expect($priced->total)->toBe('0.00')->and($priced->vat)->toBe('0.00')
        ->and(array_map(static fn (PricedLine $line): string => $line->netTotal, $priced->lines))->toBe(['0.00', '0.00']);
});

it('prices free lines at zero', function () {
    $priced = PriceInvoice::handle([['key' => 0, 'unitPrice' => '0.00', 'quantity' => 4, 'vatRate' => '14']], '0.00');

    expect($priced->subtotal)->toBe('0.00')->and($priced->lines[0]->discountShare)->toBe('0.00');
});

it('refuses a discount above the subtotal', function () {
    PriceInvoice::handle([['key' => 0, 'unitPrice' => '5.00', 'quantity' => 1, 'vatRate' => '14']], '5.01');
})->throws(InvalidArgumentException::class);

it('refuses what cannot be priced', function (array $line, string $discount) {
    expect(fn () => PriceInvoice::handle([$line], $discount))->toThrow(InvalidArgumentException::class);
})->with([
    'negative discount' => [['key' => 0, 'unitPrice' => '5.00', 'quantity' => 1, 'vatRate' => '14'], '-0.01'],
    'discount in fractions of a piaster' => [['key' => 0, 'unitPrice' => '5.00', 'quantity' => 1, 'vatRate' => '14'], '0.005'],
    'price in fractions of a piaster' => [['key' => 0, 'unitPrice' => '5.005', 'quantity' => 1, 'vatRate' => '14'], '0'],
    'negative price' => [['key' => 0, 'unitPrice' => '-1.00', 'quantity' => 1, 'vatRate' => '14'], '0'],
    'zero quantity' => [['key' => 0, 'unitPrice' => '5.00', 'quantity' => 0, 'vatRate' => '14'], '0'],
    'negative VAT rate' => [['key' => 0, 'unitPrice' => '5.00', 'quantity' => 1, 'vatRate' => '-1'], '0'],
]);

it('refuses an empty cart', function () {
    PriceInvoice::handle([], '0');
})->throws(InvalidArgumentException::class);

it('spread and VAT are exact on 10,000 random carts', function () {
    mt_srand(20261230);
    $rates = ['0.00', '5.00', '14.00'];

    for ($round = 0; $round < 10_000; $round++) {
        $lines = [];

        foreach (range(0, mt_rand(0, 7)) as $key) {
            $lines[] = [
                'key' => $key,
                'unitPrice' => sprintf('%d.%02d', mt_rand(0, mt_rand(0, 1) === 1 ? 20 : 20_000), mt_rand(0, 99)),
                'quantity' => mt_rand(1, 12),
                'vatRate' => $rates[mt_rand(0, 2)],
            ];
        }

        $subtotal = array_reduce(
            $lines,
            static fn (BigDecimal $sum, array $line): BigDecimal => $sum
                ->plus(BigDecimal::of($line['unitPrice'])->multipliedBy($line['quantity'])),
            BigDecimal::zero(),
        );
        // Mostly small discounts, sometimes all or nearly all of the subtotal.
        $discount = match (mt_rand(0, 9)) {
            0 => (string) $subtotal->toScale(2),
            1 => (string) BigDecimal::max(BigDecimal::zero(), $subtotal->minus('0.0'.mt_rand(1, 9)))->toScale(2),
            default => bcdiv(bcmul((string) $subtotal, (string) mt_rand(0, 1000), 2), '1000', 2),
        };

        $priced = PriceInvoice::handle($lines, $discount);
        $case = json_encode([$lines, $discount]);

        expect(pricedSum($priced, 'discountShare'))->toBe($priced->discount, "shares ≠ discount for {$case}")
            ->and(pricedSum($priced, 'netTotal'))->toBe($priced->total, "nets ≠ total for {$case}")
            ->and(pricedSum($priced, 'vat'))->toBe($priced->vat, "VAT ≠ Σ line VAT for {$case}")
            ->and(pricedSum($priced, 'gross'))->toBe($priced->subtotal, "gross ≠ subtotal for {$case}")
            ->and($priced->discount)->toBe((string) BigDecimal::of($discount)->toScale(2));

        foreach ($priced->lines as $i => $line) {
            $rate = BigDecimal::of($lines[$i]['vatRate']);
            $vat = BigDecimal::of($line->netTotal)->multipliedBy($rate)->dividedBy($rate->plus(100), 2, RoundingMode::HalfUp);

            expect(BigDecimal::of($line->discountShare)->isNegative())->toBeFalse("negative share for {$case}")
                ->and(BigDecimal::of($line->netTotal)->isNegative())->toBeFalse("negative net for {$case}")
                ->and($line->vat)->toBe((string) $vat, "line VAT for {$case}")
                ->and($line->key)->toBe($lines[$i]['key']);
        }
    }
});
