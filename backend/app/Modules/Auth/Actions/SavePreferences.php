<?php

declare(strict_types=1);

namespace App\Modules\Auth\Actions;

use App\Modules\Auth\Data\Preferences;
use App\Modules\Auth\Models\User;

final class SavePreferences
{
    public function handle(User $user, Preferences $preferences): User
    {
        $user->update(['locale' => $preferences->locale]);

        return $user;
    }
}
