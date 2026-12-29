<?php

declare(strict_types=1);

namespace App\Modules\Suppliers;

use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Policies\GoodsReceiptPolicy;
use App\Modules\Suppliers\Policies\SupplierPolicy;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/**
 * Suppliers, the shop's account with each (`Actions\PostSupplierEntry` is the only writer of ledger and balance), and the
 * goods received from them.
 */
final class Provider extends ServiceProvider
{
    public function boot(): void
    {
        Gate::policy(Supplier::class, SupplierPolicy::class);
        Gate::policy(GoodsReceipt::class, GoodsReceiptPolicy::class);

        Route::middleware(['api', 'tenant'])->prefix('api/suppliers')->group(__DIR__.'/routes/api.php');
        Route::middleware(['api', 'tenant'])->prefix('api/receipts')->group(__DIR__.'/routes/receipts.php');
    }
}
