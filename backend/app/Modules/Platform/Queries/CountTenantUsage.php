<?php

declare(strict_types=1);

namespace App\Modules\Platform\Queries;

use App\Modules\Platform\Data\TenantUsage;
use App\Modules\Platform\Models\Tenant;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Reads the tenant's tables directly: central code does not use tenant models. */
final class CountTenantUsage
{
    /** Null when the shop has no database or tables yet. */
    public function handle(Tenant $tenant): ?TenantUsage
    {
        if (! $tenant->database()->manager()->databaseExists($tenant->database()->getName())) {
            return null;
        }

        try {
            return $tenant->run(function (): ?TenantUsage {
                if (! Schema::hasTable('users') || ! Schema::hasTable('branches')) {
                    return null;
                }

                return new TenantUsage(
                    DB::table('branches')->where('is_active', true)->count(),
                    DB::table('users')->where('is_active', true)->count(),
                );
            });
        } finally {
            // stancl's run() stays inside the tenant when the callback throws.
            if (tenancy()->initialized) {
                tenancy()->end();
            }
        }
    }
}
