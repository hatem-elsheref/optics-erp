<?php

declare(strict_types=1);

namespace App\Modules\Auth\Policies;

use App\Modules\Auth\Models\PasswordResetRequest;
use App\Modules\Auth\Models\User;
use Illuminate\Auth\Access\Response;

/** Requests are handled by whoever manages staff, over the people they can see (UserPolicy::view). */
final class PasswordResetRequestPolicy
{
    public function __construct(private readonly UserPolicy $users) {}

    public function viewAny(User $user): bool
    {
        return $user->hasPermission('users.manage');
    }

    /** Someone out of reach is not there at all (404). The write checks the full reach under lock (GuardDelegation). */
    public function dismiss(User $user, PasswordResetRequest $passwordRequest): Response
    {
        return $this->users->view($user, $passwordRequest->user);
    }
}
