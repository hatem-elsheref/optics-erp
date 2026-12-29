<?php

declare(strict_types=1);

namespace App\Modules\Cash\Policies;

use App\Modules\Auth\Models\User;

/**
 * The cash drawer (phase 3 spec §7): `cash.operate` opens the branch's shift and, as its holder, cashes out and closes
 * it; `cash.view_all` reads every shift of the branch and closes someone else's (a forced close). Without it a person
 * reads only the shifts they held (the Queries narrow it; the Actions check the holder).
 */
final class ShiftPolicy
{
    /** List, read the current shift and a report. */
    public function viewAny(User $user): bool
    {
        return $user->hasPermission('cash.operate') || $user->hasPermission('cash.view_all');
    }

    /** Open a shift and cash out of it. */
    public function operate(User $user): bool
    {
        return $user->hasPermission('cash.operate');
    }

    /** Close: the holder (who opened it with cash.operate) or a manager. */
    public function close(User $user): bool
    {
        return $user->hasPermission('cash.operate') || $user->hasPermission('cash.view_all');
    }
}
