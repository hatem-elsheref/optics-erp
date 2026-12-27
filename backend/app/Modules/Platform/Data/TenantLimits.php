<?php

declare(strict_types=1);

namespace App\Modules\Platform\Data;

use Carbon\CarbonImmutable;

/** What to change; null leaves it as it is. */
final readonly class TenantLimits
{
    public function __construct(
        public ?int $maxBranches = null,
        public ?int $maxUsers = null,
        public ?CarbonImmutable $trialEndsAt = null,
    ) {}
}
