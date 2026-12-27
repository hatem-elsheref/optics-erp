<?php

declare(strict_types=1);

namespace App\Modules\Auth;

use App\Modules\Auth\Middleware\EnsurePasswordIsChosen;
use App\Modules\Auth\Middleware\EnsureUserIsActive;
use App\Modules\Auth\Models\PasswordResetRequest;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Auth\Policies\PasswordResetRequestPolicy;
use App\Modules\Auth\Policies\RolePolicy;
use App\Modules\Auth\Policies\UserPolicy;
use App\Modules\Auth\Support\PhoneNumber;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Routing\Router;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Laravel\Sanctum\Http\Controllers\CsrfCookieController;
use Laravel\Sanctum\Sanctum;

/** Users, roles, permissions and signing in. */
final class Provider extends ServiceProvider
{
    public function boot(Router $router): void
    {
        // What a route for signed-in, active people takes: ->middleware('staff').
        $router->middlewareGroup('staff', ['auth:sanctum', EnsureUserIsActive::class, EnsurePasswordIsChosen::class]);

        // Sessions only: there is no token table, so a bearer header must not be looked up.
        Sanctum::getAccessTokenFromRequestUsing(static fn (): ?string => null);

        // Each try at the current password is a guess at it, so a borrowed session gets few. Per shop and person.
        RateLimiter::for('own-password', static fn (Request $request) => Limit::perMinute(5)
            ->by(tenant()->getTenantKey().'|'.$request->user()->getAuthIdentifier()));

        // "Forgot password" from the sign-in screen: per shop, few per login (whoever it names), more per address (a shop
        // often shares one). The same limits whether or not the login exists.
        RateLimiter::for('password-requests', static function (Request $request): array {
            $typed = $request->input('login');
            $typed = is_string($typed) ? Str::trim($typed) : '';
            $login = PhoneNumber::normalise($typed) ?? Str::transliterate(Str::lower($typed));
            $shop = tenant()->getTenantKey();

            return [
                Limit::perMinutes(15, 5)->by('login:'.$shop.'|'.$login),
                Limit::perMinutes(15, 20)->by('ip:'.$shop.'|'.$request->ip()),
            ];
        });

        Gate::policy(PasswordResetRequest::class, PasswordResetRequestPolicy::class);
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
