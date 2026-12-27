<?php

declare(strict_types=1);

namespace App\Modules\Platform\Console;

use App\Modules\Platform\Actions\ChangeTenantStatus;
use App\Modules\Platform\Console\Concerns\FindsTenant;
use App\Modules\Platform\Enums\TenantStatus;
use Illuminate\Console\Command;

final class ActivateCommand extends Command
{
    use FindsTenant;

    protected $signature = 'platform:activate {tenant : Tenant id}';

    protected $description = 'Activate a shop, ending its trial or suspension';

    public function handle(ChangeTenantStatus $change): int
    {
        $tenant = $this->findTenant();

        if ($tenant === null) {
            return self::FAILURE;
        }

        $change->handle($tenant, TenantStatus::Active);
        $this->info("Tenant \"{$tenant->id}\" is active.");

        return self::SUCCESS;
    }
}
