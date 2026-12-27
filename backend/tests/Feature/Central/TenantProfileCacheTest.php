<?php

declare(strict_types=1);

use App\Modules\Platform\Models\Tenant;
use App\Shared\Tenancy\TenantProfile;
use Tests\Support\TestTenants;

it('is forgotten from the central context, where platform commands run', function () {
    $tenant = TestTenants::shared();
    $original = $tenant->only('name');

    try {
        tenancy()->initialize($tenant);
        TenantProfile::current();
        tenancy()->end();

        // Cached where the central context can reach it, not under the tenant's cache tag.
        $cache = app('cache.central')->store();
        expect($cache->has("tenant-profile:{$tenant->id}"))->toBeTrue();

        Tenant::findOrFail($tenant->id)->update(['name' => 'Renamed centrally']);
        TenantProfile::forget($tenant->id);
        expect($cache->has("tenant-profile:{$tenant->id}"))->toBeFalse();

        tenancy()->initialize($tenant);
        expect(TenantProfile::current()->name)->toBe('Renamed centrally');
    } finally {
        tenancy()->end();
        Tenant::findOrFail($tenant->id)->update($original);
        TenantProfile::forget($tenant->id);
    }
});
