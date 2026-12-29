<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Queries;

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\User;
use App\Modules\Stock\Models\StockLevel;
use App\Shared\Tenancy\TenantProfile;
use Carbon\CarbonImmutable;

/**
 * Only what the system holds, and only the blocks the viewer may see: a block they may not is left out. Counts follow
 * the same reach as the lists behind them. The plan's limits are the tenant's, so the current branch does not narrow
 * them; it narrows the trail. One Query per block; this puts them together.
 */
final class GetDashboard
{
    public function __construct(
        private readonly TenantBlock $tenantBlock,
        private readonly StaffBlock $staff,
        private readonly BranchesBlock $branches,
        private readonly ActivityBlock $activity,
        private readonly TodayBlock $today,
        private readonly PasswordRequestsBlock $passwordRequests,
        private readonly BranchesTodayBlock $branchesToday,
        private readonly UnassignedUsersBlock $unassigned,
        private readonly LowStockBlock $lowStock,
        private readonly TransfersIncomingBlock $transfersIncoming,
        private readonly AttentionBlock $attention,
    ) {}

    /** @return array<string, mixed> */
    public function handle(User $viewer): array
    {
        $tenant = TenantProfile::current();
        $now = CarbonImmutable::now();
        $dashboard = ['tenant' => $this->tenantBlock->handle($tenant)];

        if ($viewer->hasPermission('users.manage')) {
            $dashboard['staff'] = $this->staff->handle($viewer, $tenant);
        }

        if ($viewer->hasPermission('branches.manage') || $viewer->seesAllBranches()) {
            $dashboard['branches'] = $this->branches->handle($viewer, $tenant);
        }

        $readsTrail = $viewer->can('viewAny', AuditEvent::class);

        if ($readsTrail) {
            $dashboard['activity'] = $this->activity->handle($viewer, $now);
            $dashboard['today'] = $this->today->handle($viewer, $now);
        }

        if ($viewer->hasPermission('users.manage')) {
            $pending = $this->passwordRequests->pending($viewer);
            $dashboard['password_requests'] = $this->passwordRequests->handle($pending);
            $dashboard['branches_today'] = $this->branchesToday->handle($viewer, $now, $readsTrail, $pending);

            if ($viewer->seesAllBranches()) {
                $dashboard['unassigned_users'] = $this->unassigned->handle();
            }
        }

        $lowStock = $viewer->can('viewAny', StockLevel::class);
        $transfers = $viewer->hasPermission('stock.transfer');
        // Read once for both stock blocks.
        $branchIds = $lowStock || $transfers ? $viewer->allowedBranchIds() : [];

        if ($lowStock) {
            $dashboard += $this->lowStock->handle($branchIds);
        }

        if ($transfers) {
            $dashboard += $this->transfersIncoming->handle($branchIds);
        }

        $dashboard['attention'] = $this->attention->handle($viewer, $tenant, $now, $dashboard);

        return $dashboard;
    }
}
