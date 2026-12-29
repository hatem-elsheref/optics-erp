<?php

declare(strict_types=1);

use App\Modules\Suppliers\Controllers\SupplierPaymentController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Supplier payments — HTTP API
|--------------------------------------------------------------------------
|
| Base URL:    /api/supplier-payments
| Middleware:  api, tenant (see Suppliers\Provider), staff
| Branch:      reads are shop-wide (spec §15.1); writes need X-Branch-Id and find payments of that branch only
| Path IDs:    ULID ({payment})
|
| Spec:        docs/superpowers/specs/2026-12-28-phase-2-catalog-stock-suppliers-design.md §7.10, §16.3
|
*/

Route::middleware('staff')->group(function (): void {
    /*
    |----- Reads — START (suppliers.view) -----------------------------------
    |
    | GET /            Paged list (supplier_id, status, q, from, to, sort = paid_on | amount | created_at)
    | GET /{payment}   Show, with allocations
    |
    */
    Route::get('/', [SupplierPaymentController::class, 'index'])->name('supplier-payments.index');
    Route::get('{payment}', [SupplierPaymentController::class, 'show'])->name('supplier-payments.show');
    /*
    |----- Reads — END ------------------------------------------------------
    */

    /*
    |----- Writes — START (supplier_payments.create) ------------------------
    |
    | POST /                 Record: number, ledger, allocations (picked or oldest first); cheque_fields_required,
    |                        allocation_exceeds
    | POST /{payment}/void   {reason}: allocations removed, ledger reversed; already_void
    |
    */
    Route::middleware('branch')->group(function (): void {
        Route::post('/', [SupplierPaymentController::class, 'store'])->name('supplier-payments.store');
        Route::post('{payment}/void', [SupplierPaymentController::class, 'void'])->name('supplier-payments.void');
    });
    /*
    |----- Writes — END -----------------------------------------------------
    */
});
