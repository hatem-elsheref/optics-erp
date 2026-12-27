<?php

declare(strict_types=1);

namespace App\Modules\Auth\Middleware;

use App\Modules\Auth\Models\User;
use App\Shared\Http\ApiError;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Someone whose password was set by another (a manager's reset, the platform's) chooses their own before anything else:
 * every other request is 403 `password_change_required`.
 */
final class EnsurePasswordIsChosen
{
    /** What stays open, by route name: who am I, signing out, and choosing the password. */
    private const ALLOWED = ['auth.me', 'auth.logout', 'auth.password'];

    /** @param  Closure(Request): Response  $next */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user instanceof User && $user->must_change_password && ! $request->routeIs(...self::ALLOWED)) {
            ApiError::make('auth', 'password_change_required', status: 403);
        }

        return $next($request);
    }
}
