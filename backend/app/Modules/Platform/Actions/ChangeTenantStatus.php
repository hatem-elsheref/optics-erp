<?php

declare(strict_types=1);

namespace App\Modules\Platform\Actions;

use App\Modules\Platform\Data\PlatformAuditEntry;
use App\Modules\Platform\Enums\TenantStatus;
use App\Modules\Platform\Models\Tenant;
use Illuminate\Support\Facades\DB;

final class ChangeTenantStatus
{
    public function __construct(private readonly RecordPlatformAudit $audit) {}

    public function handle(Tenant $tenant, TenantStatus $status): void
    {
        DB::transaction(function () use ($tenant, $status): void {
            $before = $tenant->status;
            $tenant->update(['status' => $status]);

            $this->audit->handle(new PlatformAuditEntry(
                $status === TenantStatus::Suspended ? 'tenant.suspended' : 'tenant.activated',
                $tenant->id,
                ['before' => $before->value, 'after' => $status->value],
            ));
        });
    }
}
