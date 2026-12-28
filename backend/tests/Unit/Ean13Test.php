<?php

declare(strict_types=1);

use App\Shared\Documents\Ean13;

/** The GS1 check digit of the first twelve digits. */
function gs1CheckDigit(string $body): int
{
    $sum = 0;
    foreach (str_split(strrev($body)) as $i => $digit) {
        $sum += (int) $digit * ($i % 2 === 0 ? 3 : 1);
    }

    return (10 - $sum % 10) % 10;
}

it('makes a code with prefix 2, the sequence in eleven digits and the check digit', function (int $n, string $body) {
    expect(Ean13::fromSequence($n))->toBe($body.gs1CheckDigit($body))
        ->and(Ean13::isValid(Ean13::fromSequence($n)))->toBeTrue();
})->with([
    [1, '200000000001'],
    [123456, '200000123456'],
    [99999999999, '299999999999'],
]);

it('writes the first code as expected', function () {
    expect(Ean13::fromSequence(1))->toBe('2000000000015');
});

it('refuses a sequence number that does not fit', function (int $n) {
    Ean13::fromSequence($n);
})->with([0, -1, 100000000000])->throws(InvalidArgumentException::class);

it('refuses a wrong check digit, length or character', function (string $code) {
    expect(Ean13::isValid($code))->toBeFalse();
})->with(['2000000000016', '2000000000025', '200000000001', '20000000000150', '200000000001a', "2000000000015\n", '']);

it('normalises what a scanner or a keyboard gives', function (string $raw, ?string $code) {
    expect(Ean13::normalise($raw))->toBe($code);
})->with([
    'UPC-A' => [" 012345678905\n", '0012345678905'],
    'Arabic digits' => ['٤٠٠٦٣٨١٣٣٣٩٣١', '4006381333931'],
    'Persian digits' => ['۴۰۰۶۳۸۱۳۳۳۹۳۱', '4006381333931'],
    'EAN-8' => ['96385074', '96385074'],
    'GTIN-14' => ['10012345678902', '10012345678902'],
    'spaced' => ['400 6381 333931', '4006381333931'],
    'too short' => ['12a', null],
    'seven' => ['1234567', null],
    'fifteen' => ['123456789012345', null],
    'empty' => ['  ', null],
]);

it('refuses anything but digits, spaces and hyphens', function (string $raw, ?string $code) {
    expect(Ean13::normalise($raw))->toBe($code);
})->with([
    'letters around digits' => ['AB12345678CD', null],
    'one letter' => ['4006381333931a', null],
    'a dot' => ['4006.381333931', null],
    'hyphens' => ['400-6381-333931', '4006381333931'],
    'tab and no-break space' => ["400\t6381\u{00A0}333931\r\n", '4006381333931'],
    'bad bytes' => ["\xFF12345678", null],
]);
