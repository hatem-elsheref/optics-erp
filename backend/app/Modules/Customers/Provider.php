<?php

declare(strict_types=1);

namespace App\Modules\Customers;

use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Policies\CustomerPolicy;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/** Customers and their families. */
final class Provider extends ServiceProvider
{
    public function boot(): void
    {
        Gate::policy(Customer::class, CustomerPolicy::class);

        Route::middleware(['api', 'tenant'])->prefix('api/customers')->group(__DIR__.'/routes/api.php');
    }
}
