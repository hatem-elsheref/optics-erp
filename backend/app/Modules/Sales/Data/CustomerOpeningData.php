<?php

declare(strict_types=1);

namespace App\Modules\Sales\Data;

use Carbon\CarbonImmutable;

/** What the customer owed (negative: a credit they held) when the shop started keeping the account here, and as of which day. */
final readonly class CustomerOpeningData
{
    /** @param  string  $amount  signed, at most 2 places, not zero */
    public function __construct(public string $amount, public CarbonImmutable $occurredOn) {}
}
