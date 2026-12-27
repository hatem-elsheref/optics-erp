<?php

declare(strict_types=1);

namespace App\Modules\Auth\Support;

final class PhoneNumber
{
    /** An Egyptian mobile as +201XXXXXXXXX, or null when it is not one. Spaces and dashes are ignored. */
    public static function normalise(string $raw): ?string
    {
        $digits = str_replace([' ', '-'], '', $raw);

        return preg_match('/^(?:0|\+?20)(1\d{9})\z/', $digits, $match) === 1 ? '+20'.$match[1] : null;
    }
}
