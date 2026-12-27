<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Modules\Platform\Models\Tenant;
use Best\Blueprint\Tenancy\TenantDomains;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Foundation\Testing\DatabaseTransactionsManager;
use Illuminate\Support\Facades\DB;
use LogicException;
use Tests\Support\Fixtures\BranchOwnedThing;

/**
 * Runs every test inside the tenant "test", created once per PHP process, and rolls its writes back.
 * Never create or alter tables in such a test: MySQL commits the transaction on DDL. Tables that only tests
 * need go in tests/Support/migrations/tenant. Do not combine with RefreshDatabase.
 */
trait UsesTenant
{
    private bool $usesSecondTenant = false;

    protected function setUpUsesTenant(): void
    {
        $this->addTestTenantMigrations();
        Relation::morphMap(['branch_owned_thing' => BranchOwnedThing::class]);

        tenancy()->initialize(TestTenants::shared());

        if ($this->wrapsTenantInTransaction()) {
            $this->beginTenantTransaction();
        }
    }

    /**
     * As Laravel's DatabaseTransactions does: its manager does not count the wrapping transaction,
     * so after-commit callbacks, events and jobs still run.
     */
    private function beginTenantTransaction(): void
    {
        $manager = new DatabaseTransactionsManager(['tenant']);
        app()->instance('db.transactions', $manager);

        $connection = DB::connection('tenant');
        $connection->setTransactionManager($manager);
        $connection->beginTransaction();
    }

    protected function tearDownUsesTenant(): void
    {
        if (tenancy()->initialized) {
            if ($this->wrapsTenantInTransaction()) {
                DB::connection('tenant')->rollBack(0);
            }

            tenancy()->end();
        }

        if ($this->usesSecondTenant) {
            TestTenants::drop(TestTenants::OTHER);
        }
    }

    protected function tenant(): Tenant
    {
        return TestTenants::shared();
    }

    /** A fresh tenant "other", removed after the test. Tenancy stays on the test tenant. */
    protected function secondTenant(): Tenant
    {
        // Switching tenants reconnects the tenant connection, which would silently drop the transaction.
        if ($this->wrapsTenantInTransaction()) {
            throw new LogicException('secondTenant() needs uses('.WithoutTenantTransaction::class.'::class) in this test file.');
        }

        $this->usesSecondTenant = true;

        return TestTenants::create(TestTenants::OTHER);
    }

    protected function tenantUrl(string $path): string
    {
        $domains = app(TenantDomains::class);

        return $domains->url($domains->forTenant(TestTenants::SHARED), $path);
    }

    private function wrapsTenantInTransaction(): bool
    {
        return ! in_array(WithoutTenantTransaction::class, class_uses_recursive($this), true);
    }

    private function addTestTenantMigrations(): void
    {
        $path = __DIR__.'/migrations/tenant';

        if (is_dir($path)) {
            config()->push('tenancy.migration_parameters.--path', $path);
        }
    }
}
