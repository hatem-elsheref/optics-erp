<?php

declare(strict_types=1);

use App\Modules\Suppliers\Controllers\OutstandingReceiptsController;
use App\Modules\Suppliers\Controllers\SupplierAccountController;
use App\Modules\Suppliers\Controllers\SupplierController;
use App\Modules\Suppliers\Controllers\SupplierPricesController;
use App\Modules\Suppliers\Controllers\SupplierPurchasesController;
use App\Modules\Suppliers\Controllers\SupplierStatementController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Suppliers module — HTTP API
|--------------------------------------------------------------------------
|
| Base URL:    /api/suppliers
| Middleware:  api, tenant (see Suppliers\Provider), staff
| Branch:      reads are shop-wide (a supplier's account is the shop's, spec §15.1); writes need X-Branch-Id
|              (`branch`), the branch the audit trail records
| Path IDs:    ULID ({supplier})
|
| Spec:        docs/superpowers/specs/2026-12-28-phase-2-catalog-stock-suppliers-design.md §7.7, §7.11, §8, §10, §15
|
*/

Route::middleware('staff')->group(function (): void {
    /*
    |----- Reads — START (suppliers.view) -----------------------------------
    |
    | GET /             Paged list and search (q, archived, sort = name | -balance | last_activity, with or without -)
    | GET /{supplier}   Show
    | GET /{supplier}/prices        Last prices paid, paged (q) (also needs purchases.manage or costs.view);
    |                               ?variant_ids=a,b: those only, unpaged, for a receipt's lines (the cost right alone)
    | GET /{supplier}/statement     The account by date with a running balance (from, to), paged
    | GET /{supplier}/statement/export   The same as CSV, at most 10,000 rows
    | GET /{supplier}/purchases     What was received (from, to, group = month | item); values with the cost right
    | GET /{supplier}/outstanding   Posted receipts with something left, every branch, oldest first (meta.left)
    |
    */
    Route::get('/', [SupplierController::class, 'index'])->name('suppliers.index');
    Route::get('{supplier}', [SupplierController::class, 'show'])->name('suppliers.show');
    Route::get('{supplier}/prices', [SupplierPricesController::class, 'index'])->name('suppliers.prices');
    Route::get('{supplier}/statement', [SupplierStatementController::class, 'index'])->name('suppliers.statement');
    Route::get('{supplier}/statement/export', [SupplierStatementController::class, 'export'])->name('suppliers.statement.export');
    Route::get('{supplier}/purchases', [SupplierPurchasesController::class, 'index'])->name('suppliers.purchases');
    Route::get('{supplier}/outstanding', [OutstandingReceiptsController::class, 'index'])->name('suppliers.outstanding');
    /*
    |----- Reads — END ------------------------------------------------------
    */

    /*
    |----- Writes — START (suppliers.manage) --------------------------------
    |
    | POST  /                             Create
    | PATCH /{supplier}                   Change the fields sent
    | POST  /{supplier}/archive           Hide from the list, balance or not; never deleted
    | POST  /{supplier}/restore           Bring back
    | POST  /{supplier}/opening-balance   {amount (signed, not 0), occurred_on}: once (opening_already_set)
    |
    */
    Route::middleware('branch')->group(function (): void {
        Route::post('/', [SupplierController::class, 'store'])->name('suppliers.store');
        Route::patch('{supplier}', [SupplierController::class, 'update'])->name('suppliers.update');
        Route::post('{supplier}/archive', [SupplierAccountController::class, 'archive'])->name('suppliers.archive');
        Route::post('{supplier}/restore', [SupplierAccountController::class, 'restore'])->name('suppliers.restore');
        Route::post('{supplier}/opening-balance', [SupplierAccountController::class, 'opening'])->name('suppliers.opening-balance');
    });
    /*
    |----- Writes — END -----------------------------------------------------
    */
});
