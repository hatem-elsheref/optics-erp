<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Modules\Platform\Models\Tenant;
use Best\Blueprint\Tenancy\TenantDomains;
use Best\Blueprint\Tenancy\TenantSetup;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Foundation\Testing\RefreshDatabaseState;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * The real tenants behind UsesTenant. The state lives here because a trait's static property is per test class.
 */
final class TestTenants
{
    public const SHARED = 'test';

    public const OTHER = 'other';

    private static bool $prepared = false;

    /** The reused tenant; created on first use, and again if a central test wiped its record. */
    public static function shared(): Tenant
    {
        if (! self::$prepared) {
            self::prepare();

            return self::create(self::SHARED);
        }

        return Tenant::find(self::SHARED) ?? self::create(self::SHARED);
    }

    /** A new tenant, replacing whatever an earlier (possibly crashed) run left behind. */
    public static function create(string $id): Tenant
    {
        self::drop($id);

        app(TenantSetup::class)->run($id, app(TenantDomains::class)->forTenant($id), self::database($id));

        return Tenant::findOrFail($id);
    }

    public static function drop(string $id): void
    {
        $tenant = Tenant::find($id) ?? (new Tenant)->setAttribute('id', $id);
        $tenant->setAttribute('tenancy_db_name', self::database($id));
        $manager = $tenant->database()->manager();

        if ($manager->databaseExists(self::database($id))) {
            $manager->deleteDatabase($tenant);
        }

        $tenant->domains()->delete();

        if ($tenant->exists) {
            Tenant::withoutEvents(fn () => $tenant->delete());
        }
    }

    /** "blueprint_test_" so it can never collide with a real tenant's database. */
    private static function database(string $id): string
    {
        return "blueprint_test_{$id}";
    }

    private static function prepare(): void
    {
        $central = DB::connection()->getDatabaseName();

        if (! str_contains($central, 'test')) {
            throw new RuntimeException("Refusing to run tenant tests against \"{$central}\": not a test database.");
        }

        // Shared with RefreshDatabase, so a later central test does not migrate:fresh the tenant record away.
        if (! RefreshDatabaseState::$migrated) {
            Artisan::call('migrate:fresh', ['--force' => true]);
            RefreshDatabaseState::$migrated = true;
        }

        self::$prepared = true;

        $bootstrap = base_path('bootstrap/app.php');

        // The test's application is gone by now, so boot one to clean up.
        register_shutdown_function(static function () use ($bootstrap): void {
            (require $bootstrap)->make(Kernel::class)->bootstrap();
            self::drop(self::OTHER);
            self::drop(self::SHARED);
        });
    }
}
