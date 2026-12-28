<?php

declare(strict_types=1);

use App\Modules\Customers\Controllers\CustomerArchiveController;
use App\Modules\Customers\Controllers\CustomerController;
use App\Modules\Customers\Controllers\CustomerExportController;
use App\Modules\Customers\Controllers\CustomerLookupController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Customers module — HTTP API
|--------------------------------------------------------------------------
|
| Base URL:    /api/customers
| Middleware:  api, tenant (see Customers\Provider), staff
| Branch:      reads are tenant-wide; writes need X-Branch-Id (`branch`), the branch the customer is created in and
|              the audit trail's
| Path IDs:    ULID ({customer})
|
| Spec:        docs/superpowers/specs/2026-12-28-phase-1-customers-prescriptions-design.md §7.2, §9, §10, §15, §16
|
*/

Route::middleware('staff')->group(function (): void {
    /*
    |----- Reads — START ----------------------------------------------------
    |
    | GET /                 Paged list and search (q, due, has_family, archived, sort, page, per_page) (customers.view)
    | GET /lookup?phone=    Up to 10 customers with this number, own or alternative: the duplicate guard
    | GET /export           The list as CSV, same filters
    | GET /{customer}       Show, with the family
    |
    */
    Route::get('/', [CustomerController::class, 'index'])->name('customers.index');
    Route::get('lookup', CustomerLookupController::class)->name('customers.lookup');
    Route::get('export', CustomerExportController::class)->name('customers.export');
    Route::get('{customer}', [CustomerController::class, 'show'])->name('customers.show');
    /*
    |----- Reads — END ------------------------------------------------------
    */

    /*
    |----- Writes — START ---------------------------------------------------
    |
    | POST  /                       Create (customers.manage)
    | PATCH /{customer}             Change the fields sent (customers.manage)
    | POST  /{customer}/archive     Hide from the list; never deleted (customers.manage)
    | POST  /{customer}/restore     Bring back (customers.manage)
    |
    */
    Route::middleware('branch')->group(function (): void {
        Route::post('/', [CustomerController::class, 'store'])->name('customers.store');
        Route::patch('{customer}', [CustomerController::class, 'update'])->name('customers.update');
        Route::post('{customer}/archive', [CustomerArchiveController::class, 'archive'])->name('customers.archive');
        Route::post('{customer}/restore', [CustomerArchiveController::class, 'restore'])->name('customers.restore');
    });
    /*
    |----- Writes — END -----------------------------------------------------
    */
});
