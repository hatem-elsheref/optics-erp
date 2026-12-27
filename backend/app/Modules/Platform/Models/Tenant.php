<?php

declare(strict_types=1);

namespace App\Modules\Platform\Models;

use App\Modules\Platform\Enums\TenantStatus;
use App\Shared\Tenancy\TenantProfile;
use Carbon\CarbonImmutable;
use Stancl\Tenancy\Contracts\TenantWithDatabase;
use Stancl\Tenancy\Database\Concerns\HasDatabase;
use Stancl\Tenancy\Database\Concerns\HasDomains;
use Stancl\Tenancy\Database\Models\Tenant as BaseTenant;

/**
 * A shop, stored in the central database. Saving or deleting one through the model forgets its cached
 * TenantProfile; a query-builder update does not, so call TenantProfile::forget() after one.
 *
 * @property string $id
 * @property string $name
 * @property TenantStatus $status
 * @property CarbonImmutable|null $trial_ends_at
 * @property int $max_branches
 * @property int $max_users
 * @property string|null $contact_phone
 * @property string|null $notes
 */
class Tenant extends BaseTenant implements TenantWithDatabase
{
    use HasDatabase;
    use HasDomains;

    protected static function booted(): void
    {
        $forget = static function (Tenant $tenant): void {
            // After the commit, or a reader could cache the old row again in between.
            $tenant->getConnection()->afterCommit(static fn () => TenantProfile::forget((string) $tenant->getTenantKey()));
        };

        self::saved($forget);
        self::deleted($forget);
    }

    /**
     * Real columns; every other attribute is kept in the `data` JSON column.
     *
     * @return list<string>
     */
    public static function getCustomColumns(): array
    {
        return [
            'id',
            'name',
            'status',
            'trial_ends_at',
            'max_branches',
            'max_users',
            'contact_phone',
            'notes',
            'created_at',
            'updated_at',
        ];
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'status' => TenantStatus::class,
            'trial_ends_at' => 'immutable_datetime',
            'max_branches' => 'integer',
            'max_users' => 'integer',
        ];
    }
}
