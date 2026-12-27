<?php

declare(strict_types=1);

namespace App\Modules\Auth\Actions;

use Illuminate\Auth\RequestGuard;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

/** Signs out of this browser and throws its session away. */
final class EndSession
{
    public function handle(Request $request): void
    {
        Auth::guard('web')->logout();
        // Sanctum's guard remembers the user too; the new session row must not name them.
        $sanctum = Auth::guard('sanctum');

        if ($sanctum instanceof RequestGuard) {
            $sanctum->forgetUser();
        }

        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }
    }
}
