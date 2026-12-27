<?php

declare(strict_types=1);

namespace App\Modules\Audit\Queries;

use App\Modules\Audit\Data\AuditFilters;
use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\User;
use App\Shared\Http\CursorPage;
use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Database\Eloquent\Builder;

/**
 * The trail, newest first. An event belongs to a branch through `branch_id`, or through `branch_ids` when it is about
 * a person who works there. Someone without `branches.all` sees only events of the branches they are assigned to
 * (switched off ones included), so never one with neither.
 */
final class SearchAuditEvents
{
    private const PER_PAGE = 50;

    /** @return CursorPaginator<int, AuditEvent> */
    public function handle(User $viewer, AuditFilters $filters): CursorPaginator
    {
        $events = $this->visibleTo($viewer, $filters->branchId);

        $equals = [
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

    /**
     * The events the viewer may see, narrowed to one branch if asked. For anything that lists or counts the trail.
     *
     * @return Builder<AuditEvent>
     */
    public function visibleTo(User $viewer, ?string $branchId = null): Builder
    {
        $events = AuditEvent::query();

        if (! $viewer->seesAllBranches()) {
            $this->ofBranches($events, $viewer->branches->modelKeys());
        }

        if ($branchId !== null) {
            $this->ofBranches($events, [$branchId]);
        }

        return $events;
    }

    /**
     * Grouped, so the two ways of belonging stay inside one condition. No branches matches nothing.
     *
     * @param  Builder<AuditEvent>  $events
     * @param  array<array-key, mixed>  $branchIds
     */
    private function ofBranches(Builder $events, array $branchIds): void
    {
        $events->where(fn (Builder $either) => $either
            ->whereIn('branch_id', $branchIds)
            ->orWhereRaw('json_overlaps(branch_ids, ?)', [json_encode(array_values($branchIds), JSON_THROW_ON_ERROR)]));
    }
}
