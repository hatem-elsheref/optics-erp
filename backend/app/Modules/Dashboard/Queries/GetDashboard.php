<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Queries;

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Audit\Queries\SearchAuditEvents;
use App\Modules\Auth\Models\PasswordResetRequest;
use App\Modules\Auth\Models\User;
use App\Modules\Auth\Queries\ListPasswordRequests;
use App\Modules\Auth\Queries\ListUsers;
use App\Modules\Branches\Models\Branch;
use App\Modules\Stock\Models\StockLevel;
use App\Modules\Stock\Queries\BranchStock;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Tenancy\TenantProfile;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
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

    /** Today's trail on the home page; past this it says it was cut short. */
    private const TODAY_EVENTS = 300;

    private const UNASSIGNED = 10;

    private const PASSWORD_REQUESTS = 5;

    /** Whose day "today" is. */
    private const TIMEZONE = 'Africa/Cairo';

    public function __construct(
        private readonly ListUsers $users,
        private readonly ListPasswordRequests $passwordRequests,
        private readonly SearchAuditEvents $auditEvents,
        private readonly CurrentBranch $currentBranch,
        private readonly BranchStock $branchStock,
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

        $readsTrail = $viewer->can('viewAny', AuditEvent::class);

        if ($readsTrail) {
            $dashboard['activity'] = $this->activity($viewer, $now);
            $dashboard['today'] = $this->today($viewer, $now);
        }

        if ($viewer->hasPermission('users.manage')) {
            $requests = $this->pendingRequests($viewer);
            $dashboard['password_requests'] = [
                'count' => $requests->count(),
                'items' => $requests->take(self::PASSWORD_REQUESTS)->values(),
            ];
            $dashboard['branches_today'] = $this->branchesToday($viewer, $now, $readsTrail, $requests);

            if ($viewer->seesAllBranches()) {
                $dashboard['unassigned_users'] = $this->homeless()
                    ->orderByDesc('created_at')->orderByDesc('id')->limit(self::UNASSIGNED)
                    ->get(['id', 'name', 'created_at'])
                    ->toBase();
            }
        }

        if ($viewer->can('viewAny', StockLevel::class)) {
            $byBranch = $this->branchStock->lowCountByBranch($viewer->allowedBranchIds());
            // An object in JSON even with no branch at all.
            $dashboard['low_stock_by_branch'] = (object) $byBranch;

            // Of the current branch, so there is none without one; a branch the header may name is an allowed one.
            if ($this->currentBranch->has()) {
                $dashboard['low_stock'] = $byBranch[$this->currentBranch->id()] ?? 0;
            }
        }

        $dashboard['attention'] = $this->attention($viewer, $tenant, $now, $dashboard);

        return $dashboard;
    }

    /** @return array{today: int, failed_logins_24h: int, latest: Collection<int, AuditEvent>} */
    private function activity(User $viewer, CarbonImmutable $now): array
    {
        $branchId = $this->currentBranch->has() ? $this->currentBranch->id() : null;
        $events = $this->auditEvents->visibleTo($viewer, $branchId);
        [$from, $until] = $this->day($now);

        return [
            'today' => (clone $events)->where('occurred_at', '>=', $from)->where('occurred_at', '<', $until)->count(),
            'failed_logins_24h' => (clone $events)
                ->where('event', 'auth.login_failed')
                ->where('occurred_at', '>=', $now->utc()->subDay())
                ->count(),
            'latest' => $events->orderByDesc('occurred_at')->orderByDesc('id')->limit(self::LATEST)->get()->toBase(),
        ];
    }

    /**
     * Today's events the viewer may see, newest first, as many as the home page shows; narrowed like `activity`.
     *
     * @return array{first_event_at: string|null, events: Collection<int, AuditEvent>, truncated: bool}
     */
    private function today(User $viewer, CarbonImmutable $now): array
    {
        $branchId = $this->currentBranch->has() ? $this->currentBranch->id() : null;
        [$from, $until] = $this->day($now);
        $events = $this->auditEvents->visibleTo($viewer, $branchId)
            ->where('occurred_at', '>=', $from)
            ->where('occurred_at', '<', $until);

        // One more than shown says whether there were more.
        $latest = (clone $events)->orderByDesc('occurred_at')->orderByDesc('id')->limit(self::TODAY_EVENTS + 1)->get()->toBase();
        $truncated = $latest->count() > self::TODAY_EVENTS;
        $latest = $latest->take(self::TODAY_EVENTS);
        /** @var AuditEvent|null $oldest */
        $oldest = $truncated ? $events->orderBy('occurred_at')->orderBy('id')->first() : $latest->last();

        return [
            'first_event_at' => $oldest?->occurred_at->toIso8601String(),
            'events' => $latest,
            'truncated' => $truncated,
        ];
    }

    /**
     * Each branch the viewer reaches (every active one with `branches.all`, else those they are assigned to), with its
     * active staff in reach and how their day went, the trail by Cairo hour and what needs attention there.
     *
     * @param  Collection<int, PasswordResetRequest>  $requests  the pending ones the viewer could resolve
     * @return list<array<string, mixed>>
     */
    private function branchesToday(User $viewer, CarbonImmutable $now, bool $readsTrail, Collection $requests): array
    {
        $branches = $viewer->seesAllBranches()
            ? Branch::query()->where('is_active', true)->orderBy('code')->get()
            : $viewer->branches->sortBy('code')->values();

        if ($branches->isEmpty()) {
            return [];
        }

        $branchIds = $branches->modelKeys();
        $staff = $this->users->reachableBy($viewer)
            ->where('is_active', true)
            ->whereHas('branches', fn (Builder $query) => $query->whereKey($branchIds))
            ->with(['role', 'branches'])
            ->orderBy('name')->orderBy('id')
            ->get();
        $logins = $this->logins($viewer, $staff->modelKeys(), $now);
        $trail = $readsTrail ? $this->trailByBranch($viewer, $branchIds, $now) : [];

        return $branches->map(function (Branch $branch) use ($staff, $logins, $trail, $requests): array {
            $failed = $trail[$branch->id]['failed_24h'] ?? 0;
            $waiting = $requests
                ->filter(fn (PasswordResetRequest $request): bool => $request->user->branches->contains($branch->id))
                ->count();
            $attention = [];

            if ($failed >= self::FAILED_LOGINS_WARNING) {
                $attention[] = ['code' => 'failed_logins', 'params' => ['count' => $failed]];
            }

            if ($waiting > 0) {
                $attention[] = ['code' => 'password_reset_requests', 'params' => ['count' => $waiting]];
            }

            return [
                'id' => $branch->id,
                'name' => $branch->name,
                'code' => $branch->code,
                'is_active' => $branch->is_active,
                'staff' => $staff
                    ->filter(fn (User $person): bool => $person->branches->contains($branch->id))
                    ->map(fn (User $person): array => [
                        'id' => $person->id,
                        'name' => $person->name,
                        'role' => ['id' => $person->role->id, 'slug' => $person->role->slug, 'name' => $person->role->name],
                        'first_login_at' => $logins[$person->id]['first'] ?? null,
                        'last_login_at' => $logins[$person->id]['last'] ?? null,
                        'failed_logins_today' => $logins[$person->id]['failed'] ?? 0,
                    ])
                    ->values()
                    ->all(),
                'hours' => array_values($trail[$branch->id]['hours'] ?? []),
                'attention' => $attention,
            ];
        })->all();
    }

    /**
     * Today's sign-ins and failed attempts of these people, in one grouped query over the trail the viewer reaches.
     *
     * @param  list<string>  $userIds
     * @return array<string, array{first: string|null, last: string|null, failed: int}>
     */
    private function logins(User $viewer, array $userIds, CarbonImmutable $now): array
    {
        if ($userIds === []) {
            return [];
        }

        [$from, $until] = $this->day($now);
        $rows = $this->auditEvents->visibleTo($viewer)
            ->toBase()
            ->selectRaw("subject_id, min(case when event = 'auth.login' then occurred_at end) as first_at")
            ->selectRaw("max(case when event = 'auth.login' then occurred_at end) as last_at")
            ->selectRaw("sum(event = 'auth.login_failed') as failed")
            ->whereIn('event', ['auth.login', 'auth.login_failed'])
            ->where('subject_type', 'user')
            ->whereIn('subject_id', $userIds)
            ->where('occurred_at', '>=', $from)
            ->where('occurred_at', '<', $until)
            ->groupBy('subject_id')
            ->get();

        $at = fn (?string $stored): ?string => $stored === null ? null : CarbonImmutable::parse($stored, 'UTC')->toIso8601String();

        return $rows->mapWithKeys(fn (object $row): array => [(string) $row->subject_id => [
            'first' => $at($row->first_at),
            'last' => $at($row->last_at),
            'failed' => (int) $row->failed,
        ]])->all();
    }

    /**
     * The trail the viewer may see since the earlier of today's start and 24 hours ago, read once and counted per
     * branch in PHP (an event belongs to a branch through `branch_id` or `branch_ids`, as in SearchAuditEvents): today's
     * events by Cairo hour, and failed sign-ins of the last 24 hours.
     *
     * @param  list<string>  $branchIds
     * @return array<string, array{hours: array<int, array{hour: int, events: int, failed: int}>, failed_24h: int}>
     */
    private function trailByBranch(User $viewer, array $branchIds, CarbonImmutable $now): array
    {
        [$from, $until] = $this->day($now);
        $dayAgo = $now->utc()->subDay();
        $rows = $this->auditEvents->visibleTo($viewer)
            ->toBase()
            ->select(['occurred_at', 'branch_id', 'branch_ids', 'event'])
            ->where('occurred_at', '>=', $from->min($dayAgo))
            ->get();
        $wanted = array_flip($branchIds);
        $trail = [];

        foreach ($rows as $row) {
            $at = CarbonImmutable::parse($row->occurred_at, 'UTC');
            $failed = $row->event === 'auth.login_failed';
            $belongs = array_unique([$row->branch_id, ...($row->branch_ids === null ? [] : json_decode($row->branch_ids, true))]);

            foreach ($belongs as $branchId) {
                if (! is_string($branchId) || ! isset($wanted[$branchId])) {
                    continue;
                }

                $trail[$branchId] ??= ['hours' => [], 'failed_24h' => 0];

                if ($failed && $at->greaterThanOrEqualTo($dayAgo)) {
                    $trail[$branchId]['failed_24h']++;
                }

                if ($at->lessThan($from) || $at->greaterThanOrEqualTo($until)) {
                    continue;
                }

                $hour = $at->setTimezone(self::TIMEZONE)->hour;
                $trail[$branchId]['hours'][$hour] ??= ['hour' => $hour, 'events' => 0, 'failed' => 0];
                $trail[$branchId]['hours'][$hour]['events']++;
                $trail[$branchId]['hours'][$hour]['failed'] += (int) $failed;
            }
        }

        foreach ($trail as &$branch) {
            ksort($branch['hours']);
        }

        return $trail;
    }

    /**
     * The pending password requests the viewer could resolve, newest first, with whose and where they work.
     *
     * @return Collection<int, PasswordResetRequest>
     */
    private function pendingRequests(User $viewer): Collection
    {
        return $this->passwordRequests->visibleTo($viewer)
            ->with('user.branches')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get()
            ->toBase();
    }

    /**
     * Active people with no branch to work in who are not meant to need one.
     *
     * @return Builder<User>
     */
    private function homeless(): Builder
    {
        $homeless = User::query()->where('is_active', true)->whereDoesntHave('branches');
        $this->users->withoutAllBranches($homeless);

        return $homeless;
    }

    /**
     * Today in Cairo, as UTC bounds. Worked out in Cairo, then moved: a day is 23 or 25 hours long when the clocks change.
     *
     * @return array{CarbonImmutable, CarbonImmutable}
     */
    private function day(CarbonImmutable $now): array
    {
        $today = $now->setTimezone(self::TIMEZONE)->startOfDay();

        return [$today->utc(), $today->addDay()->startOfDay()->utc()];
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
                $count = $this->homeless()->count();

                if ($count > 0) {
                    $items[] = ['code' => 'users_without_branch', 'params' => ['count' => $count]];
                }
            }

            $waiting = $dashboard['password_requests']['count'];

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
