<?php

declare(strict_types=1);

namespace App\Modules\Platform\Actions;

use App\Modules\Platform\Data\PlatformAuditEntry;
use App\Modules\Platform\Models\PlatformAuditEvent;

/** Phase 0 is operated from the command line only, so the actor is always "cli". */
final class RecordPlatformAudit
{
    public function handle(PlatformAuditEntry $entry): void
    {
        PlatformAuditEvent::query()->create([
            'occurred_at' => now(),
            'actor_name' => 'cli',
            'tenant_id' => $entry->tenantId,
            'event' => $entry->event,
            'severity' => $entry->severity,
            'data' => $entry->data === [] ? null : $entry->data,
        ]);
    }
}
