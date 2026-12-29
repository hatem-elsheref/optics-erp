<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Queries;

use App\Modules\Audit\Queries\SearchAuditEvents;
use App\Modules\Auth\Models\PasswordResetRequest;
use App\Modules\Auth\Models\User;
use App\Modules\Auth\Queries\ListUsers;
use App\Modules\Branches\Models\Branch;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/** How each branch's day went, for whoever manages the people in it. */
final class BranchesTodayBlock
{
    public function __construct(
        private readonly ListUsers $users,
        private readonly SearchAuditEvents $auditEvents,
    ) {}

    /**
     * Each branch the viewer reaches (every active one with `branches.all`, else those they are assigned to), with its
     * active staff in reach and how their day went, the trail by Cairo hour and what needs attention there.
     *
     * @param  Collection<int, PasswordResetRequest>  $requests  the pending ones the viewer could resolve
     * @return list<array<string, mixed>>
     */
    public function handle(User $viewer, CarbonImmutable $now, bool $readsTrail, Collection $requests): array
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

            if ($failed >= AttentionBlock::FAILED_LOGINS_WARNING) {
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

        [$from, $until] = CairoDay::bounds($now);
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
        [$from, $until] = CairoDay::bounds($now);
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

                $hour = $at->setTimezone(CairoDay::TIMEZONE)->hour;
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
}
