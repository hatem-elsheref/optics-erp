<?php

declare(strict_types=1);

namespace App\Shared\Phone;

use App\Modules\Auth\Support\PhoneNumber;

/**
 * A customer's phone number. Any number is accepted; only an Egyptian mobile is checked, stored as +20… and marked
 * verified. Anything else is kept as its digits, with the leading + when one was typed.
 */
final readonly class Phone
{
    private function __construct(public string $value, public bool $verified) {}

    /** Null when it is not a phone number: 6 to 20 characters, digits after an optional +. */
    public static function parse(string $raw): ?self
    {
        // Separators, and the invisible direction marks that come along when a number is copied from Arabic text.
        $value = (string) preg_replace('/[\s\p{Cf}().-]+/u', '', $raw);
        $mobile = PhoneNumber::normalise((string) preg_replace('/^00/', '+', $value));

        if ($mobile !== null) {
            return new self($mobile, true);
        }

        return preg_match('/^(?=.{6,20}\z)\+?\d+\z/', $value) === 1 ? new self($value, false) : null;
    }

    /**
     * The digits to look for inside stored numbers, from a whole or partly typed one. An Egyptian mobile loses its
     * 0, +20 or 0020, so every way of typing it finds the stored +20… form.
     */
    public static function searchDigits(string $raw): string
    {
        $digits = (string) preg_replace('/\D+/', '', $raw);
        $prefix = str_starts_with(ltrim($raw), '+') ? '20|0020|0' : '0020|0|20(?=1[0125]\d{8}\z)';

        return (string) preg_replace('/^(?:'.$prefix.')(?=1[0125])/', '', $digits);
    }
}
