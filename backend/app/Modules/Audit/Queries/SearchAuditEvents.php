<?php

declare(strict_types=1);

namespace App\Modules\Audit\Queries;

use App\Modules\Audit\Data\AuditFilters;
use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\User;
use App\Shared\Http\CursorPage;
use Illuminate\Contracts\Pagination\CursorPaginator;

/**
 * The trail, newest first. Someone without `branches.all` sees only events of the branches they are assigned to
 * (switched off ones included), so never a tenant-wide event.
 */
final class SearchAuditEvents
{
    private const PER_PAGE = 50;

    /** @return CursorPaginator<int, AuditEvent> */
    public function handle(User $viewer, AuditFilters $filters): CursorPaginator
    {
        $events = AuditEvent::query();

        if (! $viewer->seesAllBranches()) {
            $events->whereIn('branch_id', $viewer->branches->modelKeys());
        }

        $equals = [
            'branch_id' => $filters->branchId,
            'actor_id' => $filters->actorId,
            'event' => $filters->event,
            'subject_type' => $filters->subjectType,
            'subject_id' => $filters->subjectId,
        ];

        foreach ($equals as $column => $value) {
            if ($value !== null) {
                $events->where($column, $value);
            }
        }

        if ($filters->from !== null) {
            $events->where('occurred_at', '>=', $filters->from);
        }

        if ($filters->to !== null) {
            $events->where('occurred_at', '<=', $filters->to);
        }

        return CursorPage::of($events->orderByDesc('occurred_at')->orderByDesc('id'), self::PER_PAGE);
    }
}
