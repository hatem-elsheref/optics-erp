<?php

declare(strict_types=1);

namespace App\Modules\Audit\Data;

use Carbon\CarbonImmutable;

/** What a reader of the trail narrows it to; null leaves that side open. */
final readonly class AuditFilters
{
    public function __construct(
        public ?string $branchId = null,
        public ?string $actorId = null,
        public ?string $event = null,
        public ?string $subjectType = null,
        public ?string $subjectId = null,
        public ?CarbonImmutable $from = null,
        public ?CarbonImmutable $to = null,
    ) {}
}
