<?php

declare(strict_types=1);

use App\Modules\Suppliers\Controllers\ReceiptController;
use App\Modules\Suppliers\Controllers\ReceiptPostingController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Goods receipts — HTTP API
|--------------------------------------------------------------------------
|
| Base URL:    /api/receipts
| Middleware:  api, tenant (see Suppliers\Provider), staff
| Branch:      the list and every write need X-Branch-Id (writes find receipts of that branch only, else 404); one
|              receipt is read from any branch (a supplier's account is the shop's, spec §15.1)
| Path IDs:    ULID ({receipt})
|
| Spec:        docs/superpowers/specs/2026-12-28-phase-2-catalog-stock-suppliers-design.md §7.8, §9, §10, §15, §16.3
|
*/

Route::middleware('staff')->group(function (): void {
    /*
    |----- Reads — START (suppliers.view) -----------------------------------
    |
    | GET /            Paged list (all_branches, supplier_id, status, payment_status, q, from, to, sort)
    | GET /{receipt}   Show, with lines (line costs with purchases.manage or costs.view)
    |
    */
    Route::get('/', [ReceiptController::class, 'index'])->middleware('branch')->name('receipts.index');
    Route::get('{receipt}', [ReceiptController::class, 'show'])->middleware('branch:optional')->name('receipts.show');
    /*
    |----- Reads — END ------------------------------------------------------
    */

    /*
    |----- Writes — START (purchases.manage) --------------------------------
    |
    | POST   /                  Save a draft
    | PATCH  /{receipt}         Replace a draft with the body (same fields as POST); not_draft
    | DELETE /{receipt}         Delete a draft; not_draft
    | POST   /{receipt}/post    Post: number, stock, ledger, last prices, allocations; not_draft, supplier_archived
    | POST   /{receipt}/void    {reason}: reverse stock and ledger, release allocations; not_draft, already_void
    |
    */
    Route::middleware('branch')->group(function (): void {
        Route::post('/', [ReceiptController::class, 'store'])->name('receipts.store');
        Route::patch('{receipt}', [ReceiptController::class, 'update'])->name('receipts.update');
        Route::delete('{receipt}', [ReceiptController::class, 'destroy'])->name('receipts.destroy');
        Route::post('{receipt}/post', [ReceiptPostingController::class, 'post'])->name('receipts.post');
        Route::post('{receipt}/void', [ReceiptPostingController::class, 'void'])->name('receipts.void');
    });
    /*
    |----- Writes — END -----------------------------------------------------
    */
});
