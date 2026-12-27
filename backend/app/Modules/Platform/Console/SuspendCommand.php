<?php

declare(strict_types=1);

namespace App\Modules\Platform\Console;

use App\Modules\Platform\Actions\ChangeTenantStatus;
use App\Modules\Platform\Console\Concerns\FindsTenant;
use App\Modules\Platform\Enums\TenantStatus;
use Illuminate\Console\Command;

final class SuspendCommand extends Command
{
    use FindsTenant;

    protected $signature = 'platform:suspend {tenant : Tenant id}';

    protected $description = 'Suspend a shop: it becomes read-only';

    public function handle(ChangeTenantStatus $change): int
    {
        $tenant = $this->findTenant();

        if ($tenant === null) {
            return self::FAILURE;
        }

        $change->handle($tenant, TenantStatus::Suspended);
        $this->info("Tenant \"{$tenant->id}\" is suspended.");

        return self::SUCCESS;
    }
}
