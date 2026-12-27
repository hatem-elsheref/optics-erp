<?php

declare(strict_types=1);

namespace App\Modules\Audit\Resources;

use App\Modules\Audit\Models\AuditEvent;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @property-read AuditEvent $resource */
final class AuditEventResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $event = $this->resource;

        return [
            'id' => $event->id,
            'occurred_at' => $event->occurred_at->toIso8601String(),
            'actor_id' => $event->actor_id,
            'actor_name' => $event->actor_name,
            'branch_id' => $event->branch_id,
            'event' => $event->event,
            'severity' => $event->severity->value,
            'subject_type' => $event->subject_type,
            'subject_id' => $event->subject_id,
            'subject_label' => $event->subject_label,
            'amount_minor' => $event->amount_minor,
            // Always an object to the client, also when nothing was recorded.
            'data' => $event->data ?: (object) [],
            'reason' => $event->reason,
            'approved_by' => $event->approved_by,
            'ip' => $event->ip,
            'device' => $event->device,
            'request_id' => $event->request_id,
        ];
    }
}
