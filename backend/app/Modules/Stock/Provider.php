<?php

declare(strict_types=1);

namespace App\Modules\Stock;

use App\Modules\Stock\Models\StockAdjustment;
use App\Modules\Stock\Models\StockLevel;
use App\Modules\Stock\Models\StockTransfer;
use App\Modules\Stock\Policies\StockPolicy;
use App\Modules\Stock\Policies\StockTransferPolicy;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/** Stock per branch: levels and the movements that made them. `Actions\MoveStock` is the only writer of both. */
final class Provider extends ServiceProvider
{
    public function boot(): void
    {
        Gate::policy(StockLevel::class, StockPolicy::class);
        Gate::policy(StockAdjustment::class, StockPolicy::class);
        Gate::policy(StockTransfer::class, StockTransferPolicy::class);

        Route::middleware(['api', 'tenant'])->prefix('api')->group(__DIR__.'/routes/api.php');
    }
}
