<?php

declare(strict_types=1);

namespace App\Modules\Auth\Middleware;

use App\Modules\Auth\Actions\EndSession;
use App\Modules\Auth\Models\User;
use Closure;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Someone deactivated while signed in is signed out on their next request. */
final class EnsureUserIsActive
{
    public function __construct(private readonly EndSession $endSession) {}

    /** @param  Closure(Request): Response  $next */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user instanceof User && ! $user->is_active) {
            $this->endSession->handle($request);

            throw new AuthenticationException;
        }

        return $next($request);
    }
}
