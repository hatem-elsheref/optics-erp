<?php

declare(strict_types=1);

namespace App\Modules\Sales;

use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/**
 * Selling: the customer's account with the shop (`Actions\PostCustomerEntry` is the only writer of ledger and balance);
 * invoices, payments and returns post to it.
 */
final class Provider extends ServiceProvider
{
    public function boot(): void
    {
        Route::middleware(['api', 'tenant'])->prefix('api/customers')->group(__DIR__.'/routes/api.php');
    }
}
