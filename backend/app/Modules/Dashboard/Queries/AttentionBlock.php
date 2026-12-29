<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Queries;

use App\Modules\Auth\Models\User;
use App\Shared\Tenancy\TenantProfile;
use Carbon\CarbonImmutable;

/** What the viewer should act on, read off the blocks already counted. */
final class AttentionBlock
{
    public const FAILED_LOGINS_WARNING = 3;

    private const TRIAL_WARNING_DAYS = 14;

    public function __construct(private readonly UnassignedUsersBlock $unassigned) {}

    /**
     * @param  array<string, mixed>  $dashboard  the blocks already counted
     * @return list<array{code: string, params: array<string, int>}>
     */
    public function handle(User $viewer, TenantProfile $tenant, CarbonImmutable $now, array $dashboard): array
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
                $count = $this->unassigned->count();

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
