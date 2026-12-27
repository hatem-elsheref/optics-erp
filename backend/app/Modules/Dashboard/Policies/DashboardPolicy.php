<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Policies;

use App\Modules\Auth\Models\User;

/** Everyone signed in has a dashboard; which blocks are on it is up to GetDashboard. */
final class DashboardPolicy
{
    public function view(User $user): bool
    {
        return true;
    }
}
