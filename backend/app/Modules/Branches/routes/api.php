<?php

declare(strict_types=1);

use App\Modules\Branches\Controllers\BranchActivationController;
use App\Modules\Branches\Controllers\BranchController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Branches module — HTTP API
|--------------------------------------------------------------------------
|
| Base URL:    /api/branches
| Middleware:  api, tenant (see Branches\Provider), staff
| Branch:      tenant-wide: no `branch` middleware, the policy bounds who reaches which branch
| Path IDs:    ULID ({branch})
|
| Spec:        docs/superpowers/specs/2026-12-27-phase-0-foundation-design.md §7.2, §8, §9
|
*/

Route::middleware('staff')->group(function (): void {
    /*
    |----- Branches — list, create, show, update — START --------------------
    |
    | GET  /            Cursor list of reachable branches (q, status, sort, per_page, cursor)
    | POST /            Create (branches.manage and branches.all)
    | GET  /{branch}    Show
    | PUT  /{branch}    Full replace (branches.manage)
    |
    */
    Route::get('/', [BranchController::class, 'index'])->name('branches.index');
    Route::post('/', [BranchController::class, 'store'])->name('branches.store');
    Route::get('{branch}', [BranchController::class, 'show'])->name('branches.show');
    Route::put('{branch}', [BranchController::class, 'update'])->name('branches.update');
    /*
    |----- Branches — list, create, show, update — END ----------------------
    */

    /*
    |----- Activation — START -----------------------------------------------
    |
    | POST /{branch}/activate      Open again, within max_branches (branches.manage)
    | POST /{branch}/deactivate    Close; branches are never deleted (branches.manage)
    |
    */
    Route::post('{branch}/activate', [BranchActivationController::class, 'activate'])->name('branches.activate');
    Route::post('{branch}/deactivate', [BranchActivationController::class, 'deactivate'])->name('branches.deactivate');
    /*
    |----- Activation — END -------------------------------------------------
    */
});
