<?php

declare(strict_types=1);

use App\Modules\Auth\Support\PhoneNumber;

it('normalises Egyptian mobile numbers', function (string $raw, ?string $expected) {
    expect(PhoneNumber::normalise($raw))->toBe($expected);
})->with([
    ['01001234567', '+201001234567'],
    ['201001234567', '+201001234567'],
    ['+20 100 123 4567', '+201001234567'],
    ['0100-123-4567', '+201001234567'],
    ['01101234567', '+201101234567'],
    ['01201234567', '+201201234567'],
    ['01501234567', '+201501234567'],
    ['01301234567', null],
    ['01401234567', null],
    ['01612345678', null],
    ['+201712345678', null],
    ['201812345678', null],
    ['01912345678', null],
    ['12345', null],
    ['02123456789', null],
    ['', null],
    ['0100123456', null],
    ['010012345678', null],
    ['+01001234567', null],
    ['0100a123456', null],
    ["01001234567\n", null],
]);
