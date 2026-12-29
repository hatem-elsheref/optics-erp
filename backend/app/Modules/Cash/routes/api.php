<?php

declare(strict_types=1);

use App\Modules\Cash\Controllers\CashMovementController;
use App\Modules\Cash\Controllers\ShiftController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Cash module — HTTP API
|--------------------------------------------------------------------------
|
| Base URL:    /api/cash
| Middleware:  api, tenant (see Cash\Provider), staff, branch (every route: a shift is the branch's drawer)
| Path IDs:    ULID ({shift})
|
| Spec:        docs/superpowers/specs/2026-12-29-phase-3-sales-jobs-design.md §6.1–6.2, §7, §8, §10, §15.1, §16.1
|
*/

Route::middleware(['staff', 'branch'])->group(function (): void {
    /*
    |----- Reads — START (cash.operate or cash.view_all) --------------------
    |
    | GET /shifts            The branch's shifts, newest first (status, page): all with cash.view_all, else own
    | GET /shifts/current    The branch's open shift, or null; the money only for its holder or cash.view_all
    | GET /shifts/{shift}    The report: totals per type and each movement (404 out of reach)
    |
    */
    Route::get('shifts', [ShiftController::class, 'index'])->name('cash.shifts.index');
    Route::get('shifts/current', [ShiftController::class, 'current'])->name('cash.shifts.current');
    Route::get('shifts/{shift}', [ShiftController::class, 'show'])->name('cash.shifts.show');
    /*
    |----- Reads — END ------------------------------------------------------
    */

    /*
    |----- Writes — START ---------------------------------------------------
    |
    | POST /shifts                 Open with a float (cash.operate): shift_already_open, branch_not_shop
    | POST /shifts/{shift}/close   Count and close (the holder, or cash.view_all): shift_closed, shift_not_holder
    | POST /movements              Expense or hand-over by the holder (cash.operate): shift_not_open,
    |                              shift_not_holder, drawer_insufficient
    |
    */
    Route::post('shifts', [ShiftController::class, 'store'])->name('cash.shifts.store');
    Route::post('shifts/{shift}/close', [ShiftController::class, 'close'])->name('cash.shifts.close');
    Route::post('movements', [CashMovementController::class, 'store'])->name('cash.movements.store');
    /*
    |----- Writes — END -----------------------------------------------------
    */
});
