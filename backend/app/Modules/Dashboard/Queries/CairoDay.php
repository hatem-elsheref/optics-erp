<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Queries;

use Carbon\CarbonImmutable;

/** Whose day "today" is, on the home page. */
final class CairoDay
{
    public const TIMEZONE = 'Africa/Cairo';

    /**
     * Today in Cairo, as UTC bounds. Worked out in Cairo, then moved: a day is 23 or 25 hours long when the clocks change.
     *
     * @return array{CarbonImmutable, CarbonImmutable}
     */
    public static function bounds(CarbonImmutable $now): array
    {
        $today = $now->setTimezone(self::TIMEZONE)->startOfDay();

        return [$today->utc(), $today->addDay()->startOfDay()->utc()];
    }
}
