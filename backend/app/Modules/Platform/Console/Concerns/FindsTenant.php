<?php

declare(strict_types=1);

namespace App\Modules\Platform\Console\Concerns;

use App\Modules\Platform\Models\Tenant;

trait FindsTenant
{
    /** The {tenant} argument, or null after saying there is none. */
    private function findTenant(): ?Tenant
    {
        $id = (string) $this->argument('tenant');
        $tenant = Tenant::query()->find($id);

        if ($tenant === null) {
            $this->error("No tenant \"{$id}\". See platform:tenants.");
        }

        return $tenant;
    }
}
