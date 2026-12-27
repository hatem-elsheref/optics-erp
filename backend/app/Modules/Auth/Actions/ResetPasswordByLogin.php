<?php

declare(strict_types=1);

namespace App\Modules\Auth\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Audit\Enums\Severity;
use App\Modules\Auth\Data\OperatorPasswordReset;
use App\Modules\Auth\Models\User;
use App\Modules\Auth\Support\PhoneNumber;
use Illuminate\Support\Facades\DB;

/**
 * The platform operator's way back in, for someone nobody in the shop can reset, such as its only owner. There is no
 * actor to guard against: people reset each other through ResetUserPassword.
 */
final class ResetPasswordByLogin
{
    public function __construct(
        private readonly RevokeUserSessions $revokeSessions,
        private readonly ResolvePasswordRequests $resolveRequests,
        private readonly RecordAudit $audit,
    ) {}

    /** The id of the person reset, or null when nobody signs in with that login. */
    public function handle(OperatorPasswordReset $data): ?string
    {
        $phone = PhoneNumber::normalise($data->login);

        return DB::transaction(function () use ($data, $phone): ?string {
            $user = User::query()
                ->where($phone === null ? 'username' : 'phone', $phone ?? $data->login)
                ->lockForUpdate()
                ->first();

            if ($user === null) {
                return null;
            }

            $user->update(['password' => $data->password, 'must_change_password' => true]);
            $this->revokeSessions->handle($user);
            $this->resolveRequests->handle($user, null);

            $this->audit->handle(new AuditEntry(
                event: 'user.password_reset',
                severity: Severity::Notice,
                subject: $user,
                subjectLabel: $user->name,
                branchIds: $user->assignedBranchIds(),
            ));

            return $user->id;
        }, attempts: 3);
    }
}
