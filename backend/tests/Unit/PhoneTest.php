<?php

declare(strict_types=1);

use App\Shared\Phone\Phone;

it('parses accepted numbers', function (string $raw, string $value, bool $verified) {
    $phone = Phone::parse($raw);

    expect($phone?->value)->toBe($value)->and($phone?->verified)->toBe($verified);
})->with([
    ['010 1234 5678', '+201012345678', true],
    ['+201012345678', '+201012345678', true],
    ['201012345678', '+201012345678', true],
    ['00201012345678', '+201012345678', true],
    ['(010) 1234-5678', '+201012345678', true],
    ["\u{200F}01012345678", '+201012345678', true],
    ['+44 20 7946 0958', '+442079460958', false],
    // 00 is the + typed another way.
    ['0044 20 7946 0958', '+442079460958', false],
    ['٠٠٤٤٢٠٧٩٤٦٠٩٥٨', '+442079460958', false],
    // Too short once 00 becomes +: kept as typed digits.
    ['001234', '001234', false],
    // Arabic keyboards: Arabic-Indic (U+0660–0669) and extended (U+06F0–06F9) digits.
    ['٠١٠١٢٣٤٥٦٧٨', '+201012345678', true],
    ['۰۱۰ ۱۲۳۴ ۵۶۷۸', '+201012345678', true],
    ['+٤٤ ٢٠ ٧٩٤٦ ٠٩٥٨', '+442079460958', false],
    ['0223456789', '0223456789', false],
    ['123456', '123456', false],
    ['12345678901234567890', '12345678901234567890', false],
]);

it('refuses what is not a phone number', function (string $raw) {
    expect(Phone::parse($raw))->toBeNull();
})->with(['', '12', 'abc', '12345', '123456789012345678901', '0100a123456', '12+345678', '++201012345678']);

it('reduces a number to the digits to search for', function (string $raw, string $expected) {
    expect(Phone::searchDigits($raw))->toBe($expected);
})->with([
    ['+20 101-234-5678', '1012345678'],
    ['+٢٠ ١٠١-٢٣٤-٥٦٧٨', '1012345678'],
    ['۰۱۰۱ ۲۳', '10123'],
    ['010 1234 5678', '1012345678'],
    ['201012345678', '1012345678'],
    ['00201012345678', '1012345678'],
    // Typed partly: the leading 0 or +20 is not part of the stored +20… form.
    ['0101 23', '10123'],
    ['+20 101', '101'],
    // The last digits stay as typed.
    ['5678', '5678'],
    ['2010', '2010'],
    ['+44 20 7946 0958', '442079460958'],
    ['0223456789', '0223456789'],
    // 00 is the + typed another way, so 0044… finds +44… and the other way round; short last digits stay.
    ['0044 20 7946 0958', '442079460958'],
    ['00442079', '442079'],
    ['0012', '0012'],
    ['00123', '00123'],
    ['abc', ''],
]);

it('masks a number for the audit trail', function (string $phone, string $masked) {
    expect(Phone::mask($phone))->toBe($masked);
})->with([
    ['+201012345678', '+20…78'],
    ['+442079460958', '+44…58'],
    ['123456', '123…56'],
]);
