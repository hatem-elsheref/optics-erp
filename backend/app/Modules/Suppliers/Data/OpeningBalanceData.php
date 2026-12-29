<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Data;

use Carbon\CarbonImmutable;

/** What was owed (negative: a credit) when the shop started keeping the account here, and as of which day. */
final readonly class OpeningBalanceData
{
    /** @param  string  $amount  signed, at most 2 places, not zero */
    public function __construct(public string $amount, public CarbonImmutable $occurredOn) {}
}
