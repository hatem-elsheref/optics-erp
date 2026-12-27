<?php

declare(strict_types=1);

namespace App\Modules\Auth\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Auth\Data\NewPassword;
use App\Modules\Auth\Models\User;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/**
 * Sets the signed-in person's password, signs out their other devices, and lifts a required change
 * and any request for a new one.
 */
final class ChangeOwnPassword
{
    public function __construct(
        private readonly RevokeUserSessions $revokeSessions,
        private readonly ResolvePasswordRequests $resolveRequests,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(User $user, NewPassword $data): void
    {
        DB::transaction(function () use ($user, $data): void {
            $user->update(['password' => $data->password, 'must_change_password' => false]);
            $this->revokeSessions->handle($user, $data->keepSessionId);
            $this->resolveRequests->handle($user, $user);
            $this->audit->handle(new AuditEntry(
                'auth.password_changed',
                subject: $user,
                subjectLabel: $user->name,
                branchIds: $user->assignedBranchIds(),
            ));
        });

        // The old cookie on this device died with the others: give it a new one.
        if ($data->keepRemembered) {
            Auth::guard('web')->login($user, true);
        }
    }
}
