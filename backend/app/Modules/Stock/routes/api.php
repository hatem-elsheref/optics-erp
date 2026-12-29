<?php

declare(strict_types=1);

use App\Modules\Stock\Controllers\AdjustmentController;
use App\Modules\Stock\Controllers\StockController;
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
    | GET /variants/{variant}/stock       The variant in each allowed branch (products.view)
    | GET /variants/{variant}/movements   Its movements in one branch (?branch_id=), paged (products.view)
    |
    */
    Route::middleware('branch')->group(function (): void {
        Route::get('stock', [StockController::class, 'index'])->name('stock.index');
        Route::get('stock/adjustments', [AdjustmentController::class, 'index'])->name('stock.adjustments.index');
    });
    Route::middleware('branch:optional')->group(function (): void {
        Route::get('stock/adjustments/{adjustment}', [AdjustmentController::class, 'show'])->name('stock.adjustments.show');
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
});
