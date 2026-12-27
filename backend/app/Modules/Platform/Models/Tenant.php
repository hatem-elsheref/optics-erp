<?php

declare(strict_types=1);

namespace App\Modules\Platform\Models;

use App\Modules\Platform\Enums\TenantStatus;
use Carbon\CarbonImmutable;
use Stancl\Tenancy\Contracts\TenantWithDatabase;
use Stancl\Tenancy\Database\Concerns\HasDatabase;
use Stancl\Tenancy\Database\Concerns\HasDomains;
use Stancl\Tenancy\Database\Models\Tenant as BaseTenant;

/**
 * A shop, stored in the central database. Call TenantProfile::forget() after changing one.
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
