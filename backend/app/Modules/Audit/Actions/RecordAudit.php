<?php

declare(strict_types=1);

namespace App\Modules\Audit\Actions;

use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Shared\Branching\CurrentBranch;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Context;
use Illuminate\Support\Str;

/**
 * Writes one event to the trail. Call it inside the same transaction as the change it records, so the two stand or
 * fall together. The actor is the signed-in user, if any.
 */
final class RecordAudit
{
    /** Hidden Context key naming who acts when nobody is signed in, e.g. the platform CLI. */
    public const ACTOR_NAME = 'audit.actor_name';

    public function handle(AuditEntry $entry): AuditEvent
    {
        $request = request();
        $user = auth()->user();
        $actor = $user instanceof User ? $user : null;

        return AuditEvent::query()->create([
            'occurred_at' => now(),
            'actor_id' => $actor?->id,
            'actor_name' => $actor === null ? Context::getHidden(self::ACTOR_NAME) : $actor->name,
            'branch_id' => $this->branchId($entry->subject),
            'branch_ids' => $this->branchIds($entry->branchIds),
            'event' => $entry->event,
            'severity' => $entry->severity,
            'subject_type' => $entry->subject?->getMorphClass(),
            'subject_id' => $entry->subject?->getKey(),
            'subject_label' => $this->fit($entry->subjectLabel, 255),
            'amount_minor' => $entry->amountMinor,
            'data' => $entry->data === [] ? null : $entry->data,
            'reason' => $this->fit($entry->reason, 255),
            'approved_by' => $entry->approvedBy,
            'ip' => $request->ip(),
            'device' => $this->fit($request->userAgent(), 255),
            'request_id' => $this->requestId($request),
        ]);
    }

    /** The subject's own branch first: deactivating branch X records X, wherever it was done from. */
    private function branchId(?Model $subject): ?string
    {
        if ($subject instanceof Branch) {
            return $subject->id;
        }

        if ($subject !== null && array_key_exists('branch_id', $subject->getAttributes())) {
            return $subject->getAttribute('branch_id');
        }

        // Resolved on each call: the binding is scoped to the request or job.
        $current = app(CurrentBranch::class);

        return $current->has() ? $current->id() : null;
    }

    /**
     * Sorted, each once; null when there are none.
     *
     * @param  list<string>  $ids
     * @return list<string>|null
     */
    private function branchIds(array $ids): ?array
    {
        $ids = array_values(array_unique($ids));
        sort($ids);

        return $ids === [] ? null : $ids;
    }

    /** The caller's X-Request-Id, else one ULID shared by everything this request records. */
    private function requestId(Request $request): string
    {
        $id = $this->fit($request->header('X-Request-Id'), 64)
            ?: $request->attributes->get('audit_request_id')
            ?: (string) Str::ulid();

        $request->attributes->set('audit_request_id', $id);

        return $id;
    }

    /** Cut to the column, and made valid UTF-8: a long or odd value must not undo the change being recorded. */
    private function fit(?string $text, int $length): ?string
    {
        return $text === null ? null : mb_substr(mb_scrub($text), 0, $length);
    }
}
