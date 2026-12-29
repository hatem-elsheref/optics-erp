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
    /** Arabic-Indic and extended Arabic-Indic digits, each in the order 0 to 9. */
    private const OTHER_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩', '۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

    private function __construct(public string $value, public bool $verified) {}

    /**
     * Null when it is not a phone number: 6 to 20 characters, digits after an optional +. A leading 00 is the + typed
     * another way and is stored as +.
     */
    public static function parse(string $raw): ?self
    {
        $raw = self::asciiDigits($raw);
        // Separators, and the invisible direction marks that come along when a number is copied from Arabic text.
        $value = (string) preg_replace('/[\s\p{Cf}().-]+/u', '', $raw);
        $international = (string) preg_replace('/^00/', '+', $value);
        $mobile = PhoneNumber::normalise($international);

        if ($mobile !== null) {
            return new self($mobile, true);
        }

        foreach ([$international, $value] as $candidate) {
            if (preg_match('/^(?=.{6,20}\z)\+?\d+\z/', $candidate) === 1) {
                return new self($candidate, false);
            }
        }

        return null;
    }

    /**
     * The digits to look for inside stored numbers, from a whole or partly typed one. An Egyptian mobile loses its
     * 0, +20 or 0020, so every way of typing it finds the stored +20… form. Any other leading 00 is the + typed
     * another way and goes too, so 0044… and +44… find each other; not before fewer than 6 digits, which may be the
     * last digits of a number.
     */
    public static function searchDigits(string $raw): string
    {
        $raw = self::asciiDigits($raw);
        $digits = (string) preg_replace('/\D+/', '', $raw);
        $prefix = str_starts_with(ltrim($raw), '+') ? '20|0020|0' : '0020|0|20(?=1[0125]\d{8}\z)';
        $digits = (string) preg_replace('/^(?:'.$prefix.')(?=1[0125])/', '', $digits);

        return (string) preg_replace('/^00(?=\d{6})/', '', $digits);
    }

    /**
     * The digits a list search looks for inside stored numbers (contains), or '' for none. Fewer than 4 typed would match
     * half the phone book. Normalised when that leaves 4 or more; otherwise as typed (less a leading 00), so last digits
     * starting 0 (0123) still match, unless a country was typed (+2010 is 10): that is the start of a number, not its end.
     */
    public static function searchTerm(string $search): string
    {
        $typed = self::typedDigits($search);

        if (strlen($typed) < 4) {
            return '';
        }

        $normalised = self::searchDigits($search);

        if (strlen($normalised) >= 4) {
            return $normalised;
        }

        $typed = (string) preg_replace('/^00/', '', $typed);

        return str_starts_with(ltrim($search), '+') || strlen($typed) < 4 ? '' : $typed;
    }

    /** Only the digits that were typed, as 0 to 9, nothing dropped. */
    public static function typedDigits(string $raw): string
    {
        return (string) preg_replace('/\D+/', '', self::asciiDigits($raw));
    }

    /** Enough of a stored number to recognise it in the audit trail, never all of it. */
    public static function mask(string $phone): string
    {
        return mb_substr($phone, 0, 3).'…'.mb_substr($phone, -2);
    }

    /** Arabic-Indic and Persian digits as 0 to 9; everything else as typed. */
    public static function asciiDigits(string $raw): string
    {
        return str_replace(self::OTHER_DIGITS, [...range('0', '9'), ...range('0', '9')], $raw);
    }
}
