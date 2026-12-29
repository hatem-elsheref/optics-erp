<?php

declare(strict_types=1);

namespace App\Modules\Cash;

use App\Modules\Cash\Models\CashShift;
use App\Modules\Cash\Policies\ShiftPolicy;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/**
 * The cash drawer: a branch's shift from its float to its count, and the cash moved during it
 * (`Actions\PostCashMovement` is the only writer of movements and of the expected cash; `Support\OpenShiftLock` is the
 * "shift" step of the lock order for every cash write).
 */
final class Provider extends ServiceProvider
{
    public function boot(): void
    {
        Gate::policy(CashShift::class, ShiftPolicy::class);

        Route::middleware(['api', 'tenant'])->prefix('api/cash')->group(__DIR__.'/routes/api.php');
    }
}
