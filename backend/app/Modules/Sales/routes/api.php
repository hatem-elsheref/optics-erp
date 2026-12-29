<?php

declare(strict_types=1);

use App\Modules\Sales\Controllers\CustomerAccountController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Sales module — customer accounts, HTTP API
|--------------------------------------------------------------------------
|
| Base URL:    /api/customers
| Middleware:  api, tenant (see Sales\Provider), staff
| Branch:      reads are shop-wide (a customer's account is the shop's); writes need X-Branch-Id (`branch`), the
|              branch the audit trail records
| Path IDs:    ULID ({customer})
|
| Spec:        docs/superpowers/specs/2026-12-29-phase-3-sales-jobs-design.md §6.5, §10
|
*/

Route::middleware('staff')->group(function (): void {
    /*
    |----- Reads — START (customers.view) -----------------------------------
    |
    | GET /{customer}/statement         The account by date with a running balance (from, to), paged
    | GET /{customer}/statement/export  The same as CSV, at most 10,000 rows
    |
    */
    Route::get('{customer}/statement', [CustomerAccountController::class, 'statement'])->name('customers.statement');
    Route::get('{customer}/statement/export', [CustomerAccountController::class, 'export'])->name('customers.statement.export');
    /*
    |----- Reads — END ------------------------------------------------------
    */

    /*
    |----- Writes — START (customers.manage) --------------------------------
    |
    | POST /{customer}/opening-balance  {amount (signed, not 0), occurred_on}: once (opening_already_set)
    |
    */
    Route::middleware('branch')->group(function (): void {
        Route::post('{customer}/opening-balance', [CustomerAccountController::class, 'opening'])->name('customers.opening-balance');
    });
    /*
    |----- Writes — END -----------------------------------------------------
    */
});
