<?php

declare(strict_types=1);

namespace App\Modules\Auth\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Audit\Enums\Severity;
use App\Modules\Auth\Enums\PasswordRequestStatus;
use App\Modules\Auth\Models\PasswordResetRequest;
use App\Modules\Auth\Models\User;
use App\Shared\Http\ApiError;
use Illuminate\Support\Facades\DB;

/** Closes a pending request without setting a password. Takes the same reach over the person as resetting it would. */
final class DismissPasswordRequest
{
    public function __construct(
        private readonly LockUser $lock,
        private readonly GuardDelegation $delegation,
        private readonly RecordAudit $audit,
    ) {}

    public function handle(PasswordResetRequest $passwordRequest, User $actor): void
    {
        DB::transaction(function () use ($passwordRequest, $actor): void {
            $passwordRequest = PasswordResetRequest::query()->lockForUpdate()->findOrFail($passwordRequest->id);

            if ($passwordRequest->status !== PasswordRequestStatus::Pending) {
                ApiError::make('request', 'not_pending');
            }

            $user = $this->lock->handle($passwordRequest->user);
            $this->delegation->reach($actor, $user, 'request');

            $passwordRequest->update([
                'status' => PasswordRequestStatus::Cancelled,
                'resolved_at' => now(),
                'resolved_by' => $actor->id,
            ]);

            $this->audit->handle(new AuditEntry(
                event: 'user.password_request_dismissed',
                severity: Severity::Notice,
                subject: $user,
                subjectLabel: $user->name,
                data: ['request_id' => $passwordRequest->id],
                branchIds: $user->assignedBranchIds(),
            ));
        }, attempts: 3);
    }
}
