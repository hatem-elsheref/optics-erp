<?php

declare(strict_types=1);

use App\Modules\Suppliers\Controllers\SupplierReturnController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Supplier returns — HTTP API
|--------------------------------------------------------------------------
|
| Base URL:    /api/supplier-returns
| Middleware:  api, tenant (see Suppliers\Provider), staff
| Branch:      reads are shop-wide (spec §15.1); a return is made from X-Branch-Id, whose stock it takes
| Path IDs:    ULID ({return})
|
| Spec:        docs/superpowers/specs/2026-12-28-phase-2-catalog-stock-suppliers-design.md §7.9, §15.3, §16.3
|
*/

Route::middleware('staff')->group(function (): void {
    /*
    |----- Reads — START (suppliers.view) -----------------------------------
    |
    | GET /           Paged list (supplier_id, goods_receipt_id, q, from, to, sort = returned_on | total | created_at)
    | GET /{return}   Show, with lines (costs with purchases.manage or costs.view)
    |
    */
    Route::get('/', [SupplierReturnController::class, 'index'])->name('supplier-returns.index');
    Route::get('{return}', [SupplierReturnController::class, 'show'])->name('supplier-returns.show');
    /*
    |----- Reads — END ------------------------------------------------------
    */

    /*
    |----- Writes — START (purchases.manage) --------------------------------
    |
    | POST /   Record, linked to a receipt or not: stock out, ledger, the receipt's left; return_exceeds_receipt,
    |          stock_insufficient
    |
    */
    Route::post('/', [SupplierReturnController::class, 'store'])->middleware('branch')->name('supplier-returns.store');
    /*
    |----- Writes — END -----------------------------------------------------
    */
});
