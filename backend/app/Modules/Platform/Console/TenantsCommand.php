<?php

declare(strict_types=1);

namespace App\Modules\Platform\Console;

use App\Modules\Platform\Models\Tenant;
use App\Modules\Platform\Queries\CountTenantUsage;
use Illuminate\Console\Command;

final class TenantsCommand extends Command
{
    protected $signature = 'platform:tenants';

    protected $description = 'List shops with their status, trial and usage against limits';

    public function handle(CountTenantUsage $usage): int
    {
        $rows = [];

        foreach (Tenant::query()->orderBy('id')->cursor() as $tenant) {
            $used = $usage->handle($tenant);

            $rows[] = [
                $tenant->id,
                $tenant->domains()->pluck('domain')->implode(', '),
                $tenant->status->value,
                $tenant->trial_ends_at?->toDateString() ?? '-',
                ($used === null ? '-' : $used->branches)."/{$tenant->max_branches}",
                ($used === null ? '-' : $used->users)."/{$tenant->max_users}",
            ];
        }

        $this->table(['Name', 'Domain', 'Status', 'Trial ends', 'Branches', 'Users'], $rows);

        return self::SUCCESS;
    }
}
