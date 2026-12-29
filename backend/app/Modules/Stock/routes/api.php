<?php

declare(strict_types=1);

use App\Modules\Stock\Controllers\AdjustmentController;
use App\Modules\Stock\Controllers\StockController;
use App\Modules\Stock\Controllers\TransferController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Stock module — HTTP API
|--------------------------------------------------------------------------
|
| Base URL:    /api/stock, /api/variants/{variant}
| Middleware:  api, tenant (see Stock\Provider), staff
| Branch:      reads default to X-Branch-Id; another branch only if the person may work in it. Writes need it.
| Costs:       avg_cost, unit_cost, value, avg_cost_after only with costs.view
|
| Spec:        docs/superpowers/specs/2026-12-28-phase-2-catalog-stock-suppliers-design.md §7, §10, §15
|
*/

Route::middleware('staff')->group(function (): void {
    /*
    |----- Reads — START ----------------------------------------------------
    |
    | GET /stock                          The current branch's levels, paged (products.view)
    | GET /stock/valuation                Each allowed branch's stock value (costs.view)
    | GET /stock/adjustments              The current branch's adjustments, paged (products.view)
    | GET /stock/adjustments/{adjustment} One, from any allowed branch (products.view)
    | GET /stock/transfers                The current branch's transfers ?direction=out|in&status=, paged
    |                                     (products.view or stock.transfer)
    | GET /stock/transfers/{transfer}     One, when the person may work in either branch (same)
    | GET /variants/{variant}/stock       The variant in each allowed branch (products.view)
    | GET /variants/{variant}/movements   Its movements in one branch (?branch_id=), paged (products.view)
    |
    */
    Route::middleware('branch')->group(function (): void {
        Route::get('stock', [StockController::class, 'index'])->name('stock.index');
        Route::get('stock/adjustments', [AdjustmentController::class, 'index'])->name('stock.adjustments.index');
        Route::get('stock/transfers', [TransferController::class, 'index'])->name('stock.transfers.index');
    });
    Route::middleware('branch:optional')->group(function (): void {
        Route::get('stock/adjustments/{adjustment}', [AdjustmentController::class, 'show'])->name('stock.adjustments.show');
        Route::get('stock/transfers/{transfer}', [TransferController::class, 'show'])->name('stock.transfers.show');
        Route::get('variants/{variant}/movements', [StockController::class, 'movements'])->name('variants.movements');
    });
    Route::get('stock/valuation', [StockController::class, 'valuation'])->name('stock.valuation');
    Route::get('variants/{variant}/stock', [StockController::class, 'variant'])->name('variants.stock');
    /*
    |----- Reads — END ------------------------------------------------------
    */

    /*
    |----- Writes — START (stock.adjust) ------------------------------------
    |
    | POST /stock/adjustments             Opening stock, count correction, damage; moves the stock at once
    | PATCH /stock/levels/{variant}       The branch's shelf and reorder point {location?, reorder_point?}
    |
    */
    Route::middleware('branch')->group(function (): void {
        Route::post('stock/adjustments', [AdjustmentController::class, 'store'])->name('stock.adjustments.store');
        Route::patch('stock/levels/{variant}', [StockController::class, 'updateLevel'])->name('stock.levels.update');
    });
    /*
    |----- Writes — END -----------------------------------------------------
    */

    /*
    |----- Transfers — START (stock.transfer) --------------------------------
    |
    | GET  /stock/transfer-destinations           Active branches but X-Branch-Id {id, code, name, kind}
    | POST /stock/transfers                       Send from X-Branch-Id {to_branch_id, note?, lines[{variant_id, quantity}]}
    | POST /stock/transfers/{transfer}/receive    At the destination (X-Branch-Id), else 404
    | POST /stock/transfers/{transfer}/cancel     At the source, while still sent, else 404
    |
    */
    Route::middleware('branch')->group(function (): void {
        Route::get('stock/transfer-destinations', [TransferController::class, 'destinations'])
            ->name('stock.transfers.destinations');
        Route::post('stock/transfers', [TransferController::class, 'store'])->name('stock.transfers.store');
        Route::post('stock/transfers/{transfer}/receive', [TransferController::class, 'receive'])->name('stock.transfers.receive');
        Route::post('stock/transfers/{transfer}/cancel', [TransferController::class, 'cancel'])->name('stock.transfers.cancel');
    });
    /*
    |----- Transfers — END --------------------------------------------------
    */
});
