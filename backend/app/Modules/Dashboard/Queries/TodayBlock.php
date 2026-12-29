<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Queries;

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Audit\Queries\SearchAuditEvents;
use App\Modules\Auth\Models\User;
use App\Shared\Branching\CurrentBranch;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/** Today's events the viewer may see, newest first, as many as the home page shows; narrowed like `activity`. */
final class TodayBlock
{
    /** Past this the trail says it was cut short. */
    private const SHOWN = 300;

    public function __construct(
        private readonly SearchAuditEvents $auditEvents,
        private readonly CurrentBranch $currentBranch,
    ) {}

    /** @return array{first_event_at: string|null, events: Collection<int, AuditEvent>, truncated: bool} */
    public function handle(User $viewer, CarbonImmutable $now): array
    {
        $branchId = $this->currentBranch->has() ? $this->currentBranch->id() : null;
        [$from, $until] = CairoDay::bounds($now);
        $events = $this->auditEvents->visibleTo($viewer, $branchId)
            ->where('occurred_at', '>=', $from)
            ->where('occurred_at', '<', $until);

        // One more than shown says whether there were more.
        $latest = (clone $events)->orderByDesc('occurred_at')->orderByDesc('id')->limit(self::SHOWN + 1)->get()->toBase();
        $truncated = $latest->count() > self::SHOWN;
        $latest = $latest->take(self::SHOWN);
        /** @var AuditEvent|null $oldest */
        $oldest = $truncated ? $events->orderBy('occurred_at')->orderBy('id')->first() : $latest->last();

        return [
            'first_event_at' => $oldest?->occurred_at->toIso8601String(),
            'events' => $latest,
            'truncated' => $truncated,
        ];
    }
}
