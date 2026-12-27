<?php

declare(strict_types=1);

namespace App\Modules\Dashboard;

use App\Modules\Dashboard\Policies\DashboardPolicy;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/** The summary a person lands on. It owns no data: it reads what the other modules hold. */
final class Provider extends ServiceProvider
{
    public function boot(): void
    {
        // No model of its own, so the policy is bound to an ability instead.
        Gate::define('dashboard.view', [DashboardPolicy::class, 'view']);

        Route::middleware(['api', 'tenant'])->prefix('api')->group(__DIR__.'/routes/api.php');
    }
}
