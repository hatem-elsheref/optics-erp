<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Queries;

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Audit\Queries\SearchAuditEvents;
use App\Modules\Auth\Models\User;
use App\Modules\Auth\Queries\ListPasswordRequests;
use App\Modules\Auth\Queries\ListUsers;
use App\Modules\Branches\Models\Branch;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Tenancy\TenantProfile;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * Only what the system holds, and only the blocks the viewer may see: a block they may not is left out. Counts follow
 * the same reach as the lists behind them. The plan's limits are the tenant's, so the current branch does not narrow
 * them; it narrows the trail.
 */
final class GetDashboard
{
    private const LATEST = 6;

    private const TRIAL_WARNING_DAYS = 14;

    private const FAILED_LOGINS_WARNING = 3;

    /** Whose day "today" is. */
    private const TIMEZONE = 'Africa/Cairo';

    public function __construct(
        private readonly ListUsers $users,
        private readonly ListPasswordRequests $passwordRequests,
        private readonly SearchAuditEvents $auditEvents,
        private readonly CurrentBranch $currentBranch,
    ) {}

    /** @return array<string, mixed> */
    public function handle(User $viewer): array
    {
        $tenant = TenantProfile::current();
        $now = CarbonImmutable::now();

        $dashboard = [
            'tenant' => [
                'name' => $tenant->name,
                'status' => $tenant->status->value,
                'trial_ends_at' => $tenant->trialEndsAt?->toIso8601String(),
            ],
        ];

        if ($viewer->hasPermission('users.manage')) {
            $dashboard['staff'] = [
                'active' => $this->users->reachableBy($viewer)->where('is_active', true)->count(),
                'max' => $tenant->maxUsers,
            ];
        }

        if ($viewer->hasPermission('branches.manage') || $viewer->seesAllBranches()) {
            $dashboard['branches'] = [
                'active' => $viewer->seesAllBranches()
                    ? Branch::query()->where('is_active', true)->count()
                    : count($viewer->allowedBranchIds()),
                'max' => $tenant->maxBranches,
            ];
        }

        if ($viewer->can('viewAny', AuditEvent::class)) {
            $dashboard['activity'] = $this->activity($viewer, $now);
        }

        $dashboard['attention'] = $this->attention($viewer, $tenant, $now, $dashboard);

        return $dashboard;
    }

    /** @return array{today: int, failed_logins_24h: int, latest: Collection<int, AuditEvent>} */
    private function activity(User $viewer, CarbonImmutable $now): array
    {
        $branchId = $this->currentBranch->has() ? $this->currentBranch->id() : null;
        $events = $this->auditEvents->visibleTo($viewer, $branchId);
        // Worked out in Cairo, then moved: a day is 23 or 25 hours long when the clocks change.
        $today = $now->setTimezone(self::TIMEZONE)->startOfDay();

        return [
            'today' => (clone $events)
                ->where('occurred_at', '>=', $today->utc())
                ->where('occurred_at', '<', $today->addDay()->startOfDay()->utc())
                ->count(),
            'failed_logins_24h' => (clone $events)
                ->where('event', 'auth.login_failed')
                ->where('occurred_at', '>=', $now->utc()->subDay())
                ->count(),
            'latest' => $events->orderByDesc('occurred_at')->orderByDesc('id')->limit(self::LATEST)->get()->toBase(),
        ];
    }

    /**
     * @param  array<string, mixed>  $dashboard  the blocks already counted
     * @return list<array{code: string, params: array<string, int>}>
     */
    private function attention(User $viewer, TenantProfile $tenant, CarbonImmutable $now, array $dashboard): array
    {
        $items = [];
        $ends = $tenant->trialEndsAt;

        if ($tenant->status->value === 'trial' && $ends !== null && $ends->greaterThan($now)
            && $ends->lessThanOrEqualTo($now->addDays(self::TRIAL_WARNING_DAYS))) {
            // A part of a day still counts as one.
            $items[] = ['code' => 'trial_ending', 'params' => ['days' => (int) ceil($now->diffInSeconds($ends) / 86400)]];
        }

        $failed = $dashboard['activity']['failed_logins_24h'] ?? 0;

        if ($failed >= self::FAILED_LOGINS_WARNING) {
            $items[] = ['code' => 'failed_logins', 'params' => ['count' => $failed]];
        }

        if ($viewer->hasPermission('users.manage')) {
            if ($viewer->seesAllBranches()) {
                $homeless = User::query()->where('is_active', true)->whereDoesntHave('branches');
                $this->users->withoutAllBranches($homeless);
                $count = $homeless->count();

                if ($count > 0) {
                    $items[] = ['code' => 'users_without_branch', 'params' => ['count' => $count]];
                }
            }

            $waiting = $this->passwordRequests->visibleTo($viewer)->count();

            if ($waiting > 0) {
                $items[] = ['code' => 'password_reset_requests', 'params' => ['count' => $waiting]];
            }

            // Everyone counts against the limit, within the viewer's reach or not.
            $active = $viewer->seesAllBranches()
                ? $dashboard['staff']['active']
                : User::query()->where('is_active', true)->count();

            if ($active >= $tenant->maxUsers - 1) {
                $items[] = ['code' => 'limit_users_near', 'params' => ['active' => $active, 'max' => $tenant->maxUsers]];
            }
        }

        if ($viewer->seesAllBranches() && $dashboard['branches']['active'] >= $tenant->maxBranches) {
            $items[] = [
                'code' => 'limit_branches_reached',
                'params' => ['active' => $dashboard['branches']['active'], 'max' => $tenant->maxBranches],
            ];
        }

        return $items;
    }
}
