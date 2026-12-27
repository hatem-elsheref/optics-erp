<?php

declare(strict_types=1);

namespace App\Modules\Auth;

use App\Modules\Auth\Middleware\EnsureUserIsActive;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Auth\Policies\RolePolicy;
use App\Modules\Auth\Policies\UserPolicy;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Routing\Router;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\Http\Controllers\CsrfCookieController;
use Laravel\Sanctum\Sanctum;

/** Users, roles, permissions and signing in. */
final class Provider extends ServiceProvider
{
    public function boot(Router $router): void
    {
        // What a route for signed-in, active people takes: ->middleware('staff').
        $router->middlewareGroup('staff', ['auth:sanctum', EnsureUserIsActive::class]);

        // Sessions only: there is no token table, so a bearer header must not be looked up.
        Sanctum::getAccessTokenFromRequestUsing(static fn (): ?string => null);

        // Each try at the current password is a guess at it, so a borrowed session gets few. Per shop and person.
        RateLimiter::for('own-password', static fn (Request $request) => Limit::perMinute(5)
            ->by(tenant()->getTenantKey().'|'.$request->user()->getAuthIdentifier()));

        Gate::policy(Role::class, RolePolicy::class);
        Gate::policy(User::class, UserPolicy::class);

        // Sessions live in the tenant database, so the tenant is chosen before one starts.
        Route::middleware(['web', 'tenant'])
            ->get('sanctum/csrf-cookie', [CsrfCookieController::class, 'show'])
            ->name('sanctum.csrf-cookie');

        Route::middleware(['api', 'tenant'])->prefix('api/auth')->group(__DIR__.'/routes/api.php');
        Route::middleware(['api', 'tenant'])->prefix('api')->group(__DIR__.'/routes/admin.php');
    }
}
