<?php

declare(strict_types=1);

namespace App\Modules\Platform\Actions;

use App\Modules\Platform\Data\OnboardingData;
use App\Modules\Platform\Data\OnboardingResult;
use App\Modules\Platform\Data\PlatformAuditEntry;
use App\Modules\Platform\Enums\TenantStatus;
use App\Modules\Platform\Exceptions\OnboardingRefused;
use App\Modules\Platform\Models\Tenant;
use App\Shared\Tenancy\TenantProfile;
use Best\Blueprint\Tenancy\TenantDomains;
use Best\Blueprint\Tenancy\TenantSetup;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Throwable;

/**
 * Record, domain, database, migrations, starter roles, first branch and owner. A shop this run created is removed
 * again if any of it fails, so the same name can be retried. A shop that existed before is never removed: run
 * again, it gets what it is missing, and nothing once it has an owner.
 */
final class OnboardTenant
{
    public function __construct(
        private readonly TenantSetup $setup,
        private readonly TenantDomains $domains,
        private readonly SeedFirstBranchAndOwner $seed,
        private readonly RecordPlatformAudit $audit,
    ) {}

    /** @throws OnboardingRefused */
    public function handle(OnboardingData $data): OnboardingResult
    {
        $tenant = Tenant::query()->find($data->name);

        if ($tenant !== null && $this->hasOwner($tenant)) {
            return new OnboardingResult($this->url($tenant), null);
        }

        $domain = $this->domain($data, $tenant);
        $database = $tenant === null ? $this->newDatabase($data->name) : $tenant->database()->getName();
        $password = Str::password(12, symbols: false);
        $created = $tenant === null;

        try {
            $this->setup->run($data->name, $domain, $database);

            $tenant = Tenant::query()->findOrFail($data->name);
            $tenant->update([
                'name' => $data->name,
                'status' => TenantStatus::Trial,
                'trial_ends_at' => now()->addDays($data->trialDays),
                'max_branches' => $data->maxBranches,
                'max_users' => $data->maxUsers,
            ]);

            $this->inTenant($tenant, fn () => $this->seed->handle($data, $password));

            $this->audit->handle(new PlatformAuditEntry('tenant.onboarded', $data->name, [
                'domain' => $domain,
                'branch_code' => $data->branchCode,
                'trial_days' => $data->trialDays,
                'max_branches' => $data->maxBranches,
                'max_users' => $data->maxUsers,
            ]));
        } catch (Throwable $e) {
            if ($created) {
                $this->discard($data->name);
            }

            throw $e;
        }

        return new OnboardingResult($this->domains->url($domain), $password);
    }

    private function domain(OnboardingData $data, ?Tenant $tenant): string
    {
        $own = $tenant?->domains()->pluck('domain')->all() ?? [];
        $domain = $data->domain ?? $own[0] ?? $this->domains->forTenant($data->name);

        if ($own !== [] && ! in_array($domain, $own, true)) {
            throw new OnboardingRefused("Tenant \"{$data->name}\" already exists with domain \"{$own[0]}\".");
        }

        $holder = config('tenancy.domain_model')::query()->where('domain', $domain)->value('tenant_id');

        if ($holder !== null && $holder !== $data->name) {
            throw new OnboardingRefused("Domain \"{$domain}\" already belongs to tenant \"{$holder}\".");
        }

        return $domain;
    }

    /** A database found under the new name belongs to something else: it is neither used nor, on failure, dropped. */
    private function newDatabase(string $name): string
    {
        $database = 'tenant_'.str_replace('-', '_', $name);
        $probe = new Tenant(['id' => $name, 'tenancy_db_name' => $database]);

        if (($error = $this->domains->databaseError($database)) !== null) {
            throw new OnboardingRefused($error);
        }

        if ($probe->database()->manager()->databaseExists($database)) {
            throw new OnboardingRefused("Database \"{$database}\" already exists and has no tenant.");
        }

        return $database;
    }

    private function hasOwner(Tenant $tenant): bool
    {
        if (! $tenant->database()->manager()->databaseExists($tenant->database()->getName())) {
            return false;
        }

        return $this->inTenant($tenant, fn (): bool => Schema::hasTable('users')
            && DB::table('users')->join('roles', 'roles.id', '=', 'users.role_id')->where('roles.slug', 'owner')->exists());
    }

    /**
     * stancl's run() stays inside the tenant when the callback throws.
     *
     * @template T
     *
     * @param  callable(): T  $callback
     * @return T
     */
    private function inTenant(Tenant $tenant, callable $callback): mixed
    {
        try {
            return $tenant->run($callback);
        } finally {
            if (tenancy()->initialized) {
                tenancy()->end();
            }
        }
    }

    private function url(Tenant $tenant): string
    {
        return $this->domains->url((string) ($tenant->domains()->value('domain') ?? $this->domains->forTenant($tenant->id)));
    }

    /** Never hides the failure that led here: a problem cleaning up is only reported. */
    private function discard(string $name): void
    {
        try {
            if (tenancy()->initialized) {
                tenancy()->end();
            }

            $tenant = Tenant::query()->find($name);

            if ($tenant === null) {
                return;
            }

            $manager = $tenant->database()->manager();

            if ($manager->databaseExists($tenant->database()->getName())) {
                $manager->deleteDatabase($tenant);
            }

            $tenant->domains()->delete();
            // Without events: the TenantDeleted pipeline would drop the database a second time.
            Tenant::withoutEvents(fn () => $tenant->delete());
            TenantProfile::forget($name);
        } catch (Throwable $e) {
            report($e);
        }
    }
}
