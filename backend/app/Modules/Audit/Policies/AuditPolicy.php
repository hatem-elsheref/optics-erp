<?php

declare(strict_types=1);

namespace App\Modules\Audit\Policies;

use App\Modules\Auth\Models\User;

/** Reading the trail takes `audit.view`; which events are seen is up to SearchAuditEvents. Nobody writes to it. */
final class AuditPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasPermission('audit.view');
    }
}
