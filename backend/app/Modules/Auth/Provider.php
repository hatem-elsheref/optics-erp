<?php

declare(strict_types=1);

namespace App\Modules\Auth;

use App\Modules\Auth\Middleware\EnsureUserIsActive;
use Illuminate\Routing\Router;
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

        // Sessions live in the tenant database, so the tenant is chosen before one starts.
        Route::middleware(['web', 'tenant'])
            ->get('sanctum/csrf-cookie', [CsrfCookieController::class, 'show'])
            ->name('sanctum.csrf-cookie');

        Route::middleware(['api', 'tenant'])->prefix('api/auth')->group(__DIR__.'/routes/api.php');
    }
}
