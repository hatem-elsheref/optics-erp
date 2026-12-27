<?php

declare(strict_types=1);

namespace App\Modules\Audit;

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Audit\Policies\AuditPolicy;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/** The audit trail. */
final class Provider extends ServiceProvider
{
    public function boot(): void
    {
        Gate::policy(AuditEvent::class, AuditPolicy::class);

        Route::middleware(['api', 'tenant'])->prefix('api')->group(__DIR__.'/routes/api.php');
    }
}
