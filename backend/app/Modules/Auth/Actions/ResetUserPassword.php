<?php

declare(strict_types=1);

namespace App\Modules\Auth\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Audit\Enums\Severity;
use App\Modules\Auth\Data\ResetPasswordData;
use App\Modules\Auth\Models\User;
use App\Shared\Http\ApiError;
use Illuminate\Support\Facades\DB;

/**
 * Sets another staff member's password, signs them out everywhere, answers their pending "forgot password" request,
 * and has them choose their own at next sign-in. One's own takes the current password (ChangeOwnPassword).
 */
final class ResetUserPassword
{
    public function __construct(
        private readonly LockUser $lock,
        private readonly GuardDelegation $delegation,
        private readonly RevokeUserSessions $revokeSessions,
        private readonly ResolvePasswordRequests $resolveRequests,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(User $user, ResetPasswordData $data, User $actor): void
    {
        if ($actor->is($user)) {
            ApiError::make('user', 'self_password');
        }

        DB::transaction(function () use ($user, $data, $actor): void {
            $user = $this->lock->handle($user);
            $this->delegation->reach($actor, $user, 'user');

            // Someone else knows it now, so the person picks their own on the way in.
            $user->update(['password' => $data->password, 'must_change_password' => true]);
            $this->revokeSessions->handle($user);
            $this->resolveRequests->handle($user, $actor);

            $this->audit->handle(new AuditEntry(
                event: 'user.password_reset',
                severity: Severity::Notice,
                subject: $user,
                subjectLabel: $user->name,
                branchIds: $user->assignedBranchIds(),
            ));
        }, attempts: 3);
    }
}
