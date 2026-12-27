<?php

declare(strict_types=1);

namespace App\Modules\Auth\Actions;

use App\Modules\Audit\Actions\RecordAudit;
use App\Modules\Audit\Data\AuditEntry;
use App\Modules\Audit\Enums\Severity;
use App\Modules\Auth\Data\PasswordRequestData;
use App\Modules\Auth\Enums\PasswordRequestStatus;
use App\Modules\Auth\Models\PasswordResetRequest;
use App\Modules\Auth\Models\User;
use App\Modules\Auth\Support\PhoneNumber;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Support\Timebox;

/**
 * Asks the shop's managers for a new password on someone's behalf. The caller learns nothing: an unknown or switched-off
 * account does nothing, and every call takes at least the same time. Asking again while one is pending refreshes it.
 */
final class RequestPasswordReset
{
    /** Far longer than the lookup and the write take, so the answer's timing says nothing. */
    public const MINIMUM_MICROSECONDS = 300_000;

    public function __construct(
        private readonly RecordAudit $audit,
        private readonly Timebox $timebox,
    ) {}

    public function handle(PasswordRequestData $data): void
    {
        $this->timebox->call(fn () => $this->record($data), self::MINIMUM_MICROSECONDS);
    }

    private function record(PasswordRequestData $data): void
    {
        $phone = PhoneNumber::normalise($data->login);
        $user = User::query()->where($phone === null ? 'username' : 'phone', $phone ?? $data->login)->first();

        if ($user === null || ! $user->is_active) {
            return;
        }

        DB::transaction(function () use ($user, $data): void {
            // One statement, so two at the same moment cannot both add a pending row (the unique index decides).
            PasswordResetRequest::query()->upsert(
                [[
                    'id' => (string) Str::ulid(),
                    'user_id' => $user->id,
                    'status' => PasswordRequestStatus::Pending->value,
                    'requested_ip' => $data->ip,
                    'user_agent' => $data->userAgent === null ? null : mb_substr($data->userAgent, 0, 255),
                ]],
                ['pending_user_id'],
                ['created_at', 'requested_ip', 'user_agent'],
            );

            $this->audit->handle(new AuditEntry(
                'auth.password_reset_requested',
                Severity::Notice,
                subject: $user,
                subjectLabel: $user->name,
                branchIds: $user->assignedBranchIds(),
            ));
        });
    }
}
