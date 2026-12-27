<?php

namespace App\Providers;

use App\Shared\Http\CodedValidator;
use App\Shared\Http\Middleware\EnsureTenantIsUsable;
use Illuminate\Cache\CacheManager;
use Illuminate\Routing\Router;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // A cache that tenancy never swaps for its tagged one (see TenantProfile).
        $this->app->singleton('cache.central', fn ($app) => new CacheManager($app));
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(Router $router): void
    {
        // Part of the "tenant" group, so every module's tenant routes get it.
        $router->aliasMiddleware('tenant.usable', EnsureTenantIsUsable::class);
        $router->pushMiddlewareToGroup('tenant', 'tenant.usable');

        // ErrorEnvelope needs to know which rule produced each message.
        Validator::resolver(fn (...$arguments) => new CodedValidator(...$arguments));
    }
}
