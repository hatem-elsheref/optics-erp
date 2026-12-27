<?php

use App\Modules\Auth\Middleware\EnsureUserIsActive;
use App\Shared\Http\ApiError;
use App\Shared\Http\ErrorEnvelope;
use App\Shared\Http\Middleware\EnsureTenantIsUsable;
use App\Shared\Http\Middleware\ResolveBranch;
use Best\Blueprint\Http\Middleware\ScopeSessionToDomain;
use Illuminate\Contracts\Auth\Middleware\AuthenticatesRequests;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\SubstituteBindings;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // The SPA signs in with a session cookie. Tenancy middleware is ahead of it in the priority list
        // (TenancyServiceProvider), so the session is read from the tenant's database.
        $middleware->statefulApi();
        // A session opened on one shop is refused on another, whatever the session store.
        $middleware->appendToGroup('api', ScopeSessionToDomain::class);
        // Signed out before anything is looked up for them.
        $middleware->appendToPriorityList(AuthenticatesRequests::class, EnsureUserIsActive::class);
        // The branch is chosen before route models are looked up, so the branch scope filters them.
        $middleware->prependToPriorityList(SubstituteBindings::class, ResolveBranch::class);
        // A suspended tenant's write is refused (402) before the branch or any bound model is looked at.
        $middleware->prependToPriorityList(ResolveBranch::class, EnsureTenantIsUsable::class);
        // There is no login page to redirect to: a guest gets 401.
        $middleware->redirectGuestsTo(fn () => null);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
        $exceptions->dontReport(ApiError::class);
        $exceptions->render(ErrorEnvelope::render(...));
    })->create();
