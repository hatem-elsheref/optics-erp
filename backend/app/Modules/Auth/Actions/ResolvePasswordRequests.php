<?php

declare(strict_types=1);

namespace App\Modules\Auth\Actions;

use App\Modules\Auth\Enums\PasswordRequestStatus;
use App\Modules\Auth\Models\PasswordResetRequest;
use App\Modules\Auth\Models\User;

/** Marks the person's pending request answered once a new password is set, by them or for them. Call it inside that write's transaction. */
final class ResolvePasswordRequests
{
    public function handle(User $user, ?User $by): void
    {
        PasswordResetRequest::query()
            ->where('user_id', $user->id)
            ->where('status', PasswordRequestStatus::Pending)
            ->update([
                'status' => PasswordRequestStatus::Resolved,
                'resolved_at' => now(),
                'resolved_by' => $by?->id,
            ]);
    }
}
