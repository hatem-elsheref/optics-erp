<?php

declare(strict_types=1);

namespace App\Modules\Platform\Actions;

use App\Modules\Platform\Data\PlatformAuditEntry;
use App\Modules\Platform\Data\TenantLimits;
use App\Modules\Platform\Models\Tenant;
use Illuminate\Support\Facades\DB;

/** Lowering a limit below what is in use is allowed: it only stops new ones being added. */
final class ChangeTenantLimits
{
    public function __construct(private readonly RecordPlatformAudit $audit) {}

    public function handle(Tenant $tenant, TenantLimits $limits): void
    {
        $changes = array_filter([
            'max_branches' => $limits->maxBranches,
            'max_users' => $limits->maxUsers,
            'trial_ends_at' => $limits->trialEndsAt,
        ], static fn (mixed $value): bool => $value !== null);

        DB::transaction(function () use ($tenant, $changes): void {
            $before = $this->values($tenant, array_keys($changes));
            $tenant->update($changes);

            $this->audit->handle(new PlatformAuditEntry('tenant.limits_changed', $tenant->id, [
                'before' => $before,
                'after' => $this->values($tenant, array_keys($changes)),
            ]));
        });
    }

    /**
     * @param  list<string>  $columns
     * @return array<string, mixed>
     */
    private function values(Tenant $tenant, array $columns): array
    {
        $values = [];

        foreach ($columns as $column) {
            $value = $tenant->getAttribute($column);
            $values[$column] = $value instanceof \DateTimeInterface ? $value->format(DATE_ATOM) : $value;
        }

        return $values;
    }
}
