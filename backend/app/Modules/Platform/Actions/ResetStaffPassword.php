<?php

declare(strict_types=1);

namespace App\Modules\Platform\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Auth\Actions\ResetPasswordByLogin;
use App\Modules\Auth\Data\OperatorPasswordReset;
use App\Modules\Platform\Data\PlatformAuditEntry;
use App\Modules\Platform\Models\Tenant;
use Illuminate\Support\Facades\Context;

/** Recorded in the shop's trail as done by "platform", then in the platform's own. */
final class ResetStaffPassword
{
    public function __construct(
        private readonly ResetPasswordByLogin $reset,
        private readonly RecordPlatformAudit $audit,
    ) {}

    /** False when nobody in the shop signs in with that login. */
    public function handle(Tenant $tenant, OperatorPasswordReset $data): bool
    {
        try {
            $userId = $tenant->run(fn (): ?string => Context::scope(
                fn (): ?string => $this->reset->handle($data),
                hidden: [RecordAudit::ACTOR_NAME => 'platform'],
            ));
        } finally {
            // stancl's run() stays inside the tenant when the callback throws.
            if (tenancy()->initialized) {
                tenancy()->end();
            }
        }

        if ($userId === null) {
            return false;
        }

        $this->audit->handle(new PlatformAuditEntry('tenant.password_reset', $tenant->id, ['user_id' => $userId]));

        return true;
    }
}
