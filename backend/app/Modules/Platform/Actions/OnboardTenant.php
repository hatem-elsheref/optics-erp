<?php

declare(strict_types=1);

namespace App\Modules\Platform\Actions;

use App\Modules\Platform\Data\OnboardingData;
use App\Modules\Platform\Data\OnboardingResult;
use App\Modules\Platform\Data\PlatformAuditEntry;
use App\Modules\Platform\Enums\TenantStatus;
use App\Modules\Platform\Exceptions\OnboardingCleanupFailed;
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
 * again if any of it fails, so the same name can be retried. A shop that existed before is never removed and keeps
 * its name, status and limits: run again, it gets what it is missing, and nothing once it has an owner. One run at
 * a time per name, or one could remove what another is making.
 */
final class OnboardTenant
{
    public function __construct(
        private readonly TenantSetup $setup,
        private readonly TenantDomains $domains,
        private readonly SeedFirstBranchAndOwner $seed,
        private readonly RecordPlatformAudit $audit,
    ) {}

    /**
     * The MySQL lock held while a name is onboarded. Lock names are server-wide and at most 64 characters.
     */
    public static function lockName(string $name): string
    {
        $central = DB::connection(config('tenancy.database.central_connection'))->getDatabaseName();

        return 'onboard:'.md5("{$central}:{$name}");
    }

    /**
     * @throws OnboardingRefused
     * @throws OnboardingCleanupFailed
     */
    public function handle(OnboardingData $data): OnboardingResult
    {
        // MySQL frees it by itself if this process dies.
        $central = DB::connection(config('tenancy.database.central_connection'));
        $lock = self::lockName($data->name);

        if ((int) $central->scalar('select get_lock(?, 0)', [$lock]) !== 1) {
            throw new OnboardingRefused("Tenant \"{$data->name}\" is already being onboarded by another run.");
        }

        try {
            return $this->onboard($data);
        } finally {
            $central->scalar('select release_lock(?)', [$lock]);
        }
    }

    private function onboard(OnboardingData $data): OnboardingResult
    {
        $tenant = Tenant::query()->find($data->name);

        if ($tenant !== null && $this->hasOwner($tenant)) {
            return new OnboardingResult($this->url($tenant), null, false);
        }

        $domain = $this->domain($data, $tenant);
        $database = $tenant === null ? $this->newDatabase($data->name) : $tenant->database()->getName();
        $password = Str::password(12, symbols: false);
        $created = $tenant === null;

        try {
            $this->setup->run($data->name, $domain, $database);

            $tenant = Tenant::query()->findOrFail($data->name);
            $profile = [];

            if ($created) {
                $tenant->update([
                    'name' => $data->name,
                    'status' => TenantStatus::Trial,
                    'trial_ends_at' => now()->addDays($data->trialDays),
                    'max_branches' => $data->maxBranches,
                    'max_users' => $data->maxUsers,
                ]);
                $profile = [
                    'trial_days' => $data->trialDays,
                    'max_branches' => $data->maxBranches,
                    'max_users' => $data->maxUsers,
                ];
            }

            $this->inTenant($tenant, fn () => $this->seed->handle($data, $password));

            $this->audit->handle(new PlatformAuditEntry(
                'tenant.onboarded',
                $data->name,
                ['domain' => $domain, 'branch_code' => $data->branchCode, ...$profile],
            ));
        } catch (Throwable $e) {
            if ($created) {
                $this->discard($data->name, $database, $domain, $e);
            }

            throw $e;
        }

        return new OnboardingResult($this->domains->url($domain), $password, $created);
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
        $database = config('tenancy.database.prefix').str_replace('-', '_', $name).config('tenancy.database.suffix');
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
            && DB::table('users')->join('roles', 'roles.id', '=', 'users.role_id')->where('roles.is_system', true)->exists());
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

    /** @throws OnboardingCleanupFailed carrying both failures, so the one that led here is not lost */
    private function discard(string $name, string $database, string $domain, Throwable $cause): void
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

            throw new OnboardingCleanupFailed(
                "Cleaning up failed too ({$e->getMessage()}). Check what was left behind and remove it before running "
                ."the command again: tenant \"{$name}\", database \"{$database}\", domain \"{$domain}\".",
                previous: $cause,
            );
        }
    }
}
