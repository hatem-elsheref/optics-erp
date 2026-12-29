<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Queries;

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Audit\Queries\SearchAuditEvents;
use App\Modules\Auth\Models\User;
use App\Shared\Branching\CurrentBranch;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/** The trail in numbers and its newest events, narrowed to the active branch. */
final class ActivityBlock
{
    private const LATEST = 6;

    public function __construct(
        private readonly SearchAuditEvents $auditEvents,
        private readonly CurrentBranch $currentBranch,
    ) {}

    /** @return array{today: int, failed_logins_24h: int, latest: Collection<int, AuditEvent>} */
    public function handle(User $viewer, CarbonImmutable $now): array
    {
        $branchId = $this->currentBranch->has() ? $this->currentBranch->id() : null;
        $events = $this->auditEvents->visibleTo($viewer, $branchId);
        [$from, $until] = CairoDay::bounds($now);

        return [
            'today' => (clone $events)->where('occurred_at', '>=', $from)->where('occurred_at', '<', $until)->count(),
            'failed_logins_24h' => (clone $events)
                ->where('event', 'auth.login_failed')
                ->where('occurred_at', '>=', $now->utc()->subDay())
                ->count(),
            'latest' => $events->orderByDesc('occurred_at')->orderByDesc('id')->limit(self::LATEST)->get()->toBase(),
        ];
    }
}
