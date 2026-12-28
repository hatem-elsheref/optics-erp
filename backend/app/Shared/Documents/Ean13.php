<?php

declare(strict_types=1);

namespace App\Shared\Documents;

use InvalidArgumentException;

/** Barcodes: the shop's own EAN-13 codes, and the one form every scanned or typed code is stored and looked up in. */
final class Ean13
{
    /** GS1 keeps prefix 2 for codes used inside one business, so ours never meets a supplier's. */
    private const PREFIX = '2';

    private const MAX_SEQUENCE = 99_999_999_999;

    public static function fromSequence(int $n): string
    {
        if ($n < 1 || $n > self::MAX_SEQUENCE) {
            throw new InvalidArgumentException("No barcode for sequence number {$n}.");
        }

        $body = self::PREFIX.sprintf('%011d', $n);

        return $body.self::checkDigit($body);
    }

    public static function isValid(string $code): bool
    {
        return preg_match('/^\d{13}$/D', $code) === 1 && $code[12] === self::checkDigit(substr($code, 0, 12));
    }

    /**
     * Whitespace and hyphens are dropped, Arabic and Persian digits become ASCII, and a UPC-A (12 digits) gets the
     * leading 0 that makes it an EAN-13. Null when anything else is there, or unless 8 to 14 digits are left. The check
     * digit is not checked: a supplier's barcode is kept as given.
     */
    public static function normalise(string $raw): ?string
    {
        $digits = preg_split('//u', '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', -1, PREG_SPLIT_NO_EMPTY) ?: [];
        // Null for bytes that are no UTF-8.
        $code = preg_replace('/[\s-]+/u', '', str_replace($digits, str_split('01234567890123456789'), $raw));

        if ($code === null || preg_match('/^\d+$/D', $code) !== 1) {
            return null;
        }

        if (strlen($code) === 12) {
            return '0'.$code;
        }

        return strlen($code) >= 8 && strlen($code) <= 14 ? $code : null;
    }

    /** GS1: from the left, the twelve digits weigh 1, 3, 1, 3, …; the check digit completes the sum to a ten. */
    private static function checkDigit(string $body): string
    {
        $sum = 0;
        for ($i = 0; $i < 12; $i++) {
            $sum += (int) $body[$i] * ($i % 2 === 0 ? 1 : 3);
        }

        return (string) ((10 - $sum % 10) % 10);
    }
}
