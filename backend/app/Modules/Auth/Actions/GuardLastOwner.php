<?php

declare(strict_types=1);

namespace App\Modules\Auth\Actions;

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Shared\Http\ApiError;

/**
 * A shop keeps at least one active owner. Call it, inside the transaction, before switching someone off or moving
 * them out of the owner role: the owners stay locked until it ends, so two cannot step down at once.
 */
final class GuardLastOwner
{
    public function handle(User $user): void
    {
        $owners = User::query()
            ->where('is_active', true)
            ->whereIn('role_id', Role::query()->where('is_system', true)->select('id'))
            ->lockForUpdate()
            ->pluck('id');

        if ($owners->count() === 1 && $owners->first() === $user->id) {
            ApiError::make('user', 'last_owner');
        }
    }
}
