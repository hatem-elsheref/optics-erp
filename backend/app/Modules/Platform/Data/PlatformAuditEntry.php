<?php

declare(strict_types=1);

namespace App\Modules\Platform\Data;

use App\Modules\Audit\Enums\Severity;

final readonly class PlatformAuditEntry
{
    /** @param  array<string, mixed>  $data  never put secrets in it */
    public function __construct(
        public string $event,
        public string $tenantId,
        public array $data = [],
        public Severity $severity = Severity::Notice,
    ) {}
}
