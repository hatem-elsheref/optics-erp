<?php

declare(strict_types=1);

namespace App\Shared\Tenancy;

use App\Modules\Platform\Enums\TenantStatus;
use App\Modules\Platform\Models\Tenant;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Cache\Repository;

/**
 * What tenant code may know about its own central record: status and limits. Tenant modules read this
 * instead of the Platform model.
 */
final readonly class TenantProfile
{
    private const TTL_SECONDS = 600;

    public function __construct(
        public string $name,
        public TenantStatus $status,
        public ?CarbonImmutable $trialEndsAt,
        public int $maxBranches,
        public int $maxUsers,
    ) {}

    public static function current(): self
    {
        $id = (string) tenant()->getTenantKey();

        // Plain values: the cache does not unserialize objects (cache.serializable_classes).
        $values = self::cache()->remember(self::key($id), self::TTL_SECONDS, static function () use ($id): array {
            $tenant = Tenant::query()->findOrFail($id);

            return [
                'name' => $tenant->name,
                'status' => $tenant->status->value,
                'trial_ends_at' => $tenant->trial_ends_at?->toIso8601String(),
                'max_branches' => $tenant->max_branches,
                'max_users' => $tenant->max_users,
            ];
        });

        return new self(
            $values['name'],
            TenantStatus::from($values['status']),
            $values['trial_ends_at'] === null ? null : CarbonImmutable::parse($values['trial_ends_at']),
            $values['max_branches'],
            $values['max_users'],
        );
    }

    public static function forget(string $tenantId): void
    {
        self::cache()->forget(self::key($tenantId));
    }

    /** Whether the tenant may write. A trial without an end date has not ended. */
    public function usable(CarbonImmutable $now): bool
    {
        return match ($this->status) {
            TenantStatus::Active => true,
            TenantStatus::Trial => $this->trialEndsAt === null || $this->trialEndsAt->greaterThan($now),
            TenantStatus::Suspended => false,
        };
    }

    private static function key(string $tenantId): string
    {
        return "tenant-profile:{$tenantId}";
    }

    /** Not the `cache` binding: inside a tenant it tags keys, so a central forget() would miss them. */
    private static function cache(): Repository
    {
        return app('cache.central')->store();
    }
}
