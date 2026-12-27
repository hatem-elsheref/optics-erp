<?php

declare(strict_types=1);

use App\Modules\Dashboard\Controllers\DashboardController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Dashboard module — HTTP API
|--------------------------------------------------------------------------
|
| Base URL:    /api
| Middleware:  api, tenant (see Dashboard\Provider), staff
| Branch:      optional: X-Branch-Id narrows the activity figures
|
| GET    /dashboard    Summary of what needs attention, with the blocks the person may see (backend/CLAUDE.md).
|
*/

Route::middleware(['staff', 'branch:optional'])->group(function (): void {
    Route::get('dashboard', DashboardController::class)->name('dashboard.show');
});
