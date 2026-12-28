<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions;

use App\Modules\Prescriptions\Models\Prescription;
use App\Modules\Prescriptions\Policies\PrescriptionPolicy;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/** Prescriptions: in-shop exams and outside prescriptions, their lines and corrections. */
final class Provider extends ServiceProvider
{
    public function boot(): void
    {
        Gate::policy(Prescription::class, PrescriptionPolicy::class);

        Route::middleware(['api', 'tenant'])->prefix('api')->group(__DIR__.'/routes/api.php');
    }
}
