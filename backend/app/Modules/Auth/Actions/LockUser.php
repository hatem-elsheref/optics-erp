<?php

declare(strict_types=1);

namespace App\Modules\Auth\Actions;

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;

/**
 * Reads a person again under lock, with their role and branches, so what is checked and recorded is what the write
 * replaces. Call it first in the transaction.
 */
final class LockUser
{
    public function handle(User $user): User
    {
        $user = User::query()->lockForUpdate()->findOrFail($user->id);
        $user->setRelation('role', Role::query()->lockForUpdate()->findOrFail($user->role_id));

        return $user->load('branches');
    }
}
