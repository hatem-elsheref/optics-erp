<?php

declare(strict_types=1);

namespace App\Shared\Http\Middleware;

use App\Shared\Http\ApiError;
use App\Shared\Tenancy\TenantProfile;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** A suspended or expired-trial tenant is read-only, not locked out. */
final class EnsureTenantIsUsable
{
    /** Writes that stay open, by route name: getting in and out, and one's own password. */
    private const ALWAYS_OPEN = ['auth.login', 'auth.logout', 'auth.password'];

    /** @param  Closure(Request): Response  $next */
    public function handle(Request $request, Closure $next): Response
    {
        $isWrite = ! $request->isMethod('GET') && ! $request->isMethod('HEAD');

        if ($isWrite && ! $request->routeIs(...self::ALWAYS_OPEN) && ! TenantProfile::current()->usable(CarbonImmutable::now())) {
            ApiError::make('tenant', 'tenant_suspended', status: 402);
        }

        return $next($request);
    }
}
