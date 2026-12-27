<?php

declare(strict_types=1);

namespace App\Modules\Branches;

use App\Modules\Branches\Models\Branch;
use App\Modules\Branches\Policies\BranchPolicy;
use App\Shared\Branching\CurrentBranch;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

final class Provider extends ServiceProvider
{
    public function register(): void
    {
        // Scoped, not singleton: a branch must never carry over to the next request or job.
        $this->app->scoped(CurrentBranch::class);
    }

    public function boot(): void
    {
        Gate::policy(Branch::class, BranchPolicy::class);

        Route::middleware(['api', 'tenant'])->prefix('api/branches')->group(__DIR__.'/routes/api.php');
    }
}
