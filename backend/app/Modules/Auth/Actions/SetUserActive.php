<?php

declare(strict_types=1);

namespace App\Modules\Auth\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Audit\Enums\Severity;
use App\Modules\Auth\Models\User;
use App\Shared\Http\ApiError;
use Illuminate\Support\Facades\DB;

/**
 * Switches a staff member on or off; off signs them out everywhere. Asking for the state they are already in changes
 * and records nothing.
 */
final class SetUserActive
{
    public function __construct(
        private readonly LockUser $lock,
        private readonly GuardDelegation $delegation,
        private readonly GuardUserLimit $limit,
        private readonly GuardLastOwner $lastOwner,
        private readonly RevokeUserSessions $revokeSessions,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(User $user, bool $active, User $actor): User
    {
        return DB::transaction(function () use ($user, $active, $actor): User {
            $user = $this->lock->handle($user);
            $this->delegation->reach($actor, $user, 'user');

            if ($user->is_active === $active) {
                return $user;
            }

            if ($active) {
                $this->limit->handle();
            } else {
                $this->lastOwner->handle($user);

                if ($user->is($actor)) {
                    ApiError::make('user', 'self_deactivate');
                }
            }

            $user->update(['is_active' => $active]);

            if (! $active) {
                $this->revokeSessions->handle($user);
            }

            $this->audit->handle(new AuditEntry(
                event: $active ? 'user.activated' : 'user.deactivated',
                severity: Severity::Notice,
                subject: $user,
                subjectLabel: $user->name,
                branchIds: $user->assignedBranchIds(),
            ));

            return $user;
        }, attempts: 3);
    }
}
