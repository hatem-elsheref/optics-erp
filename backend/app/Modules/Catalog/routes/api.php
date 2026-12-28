<?php

declare(strict_types=1);

use App\Modules\Catalog\Controllers\BrandController;
use App\Modules\Catalog\Controllers\ProductArchiveController;
use App\Modules\Catalog\Controllers\ProductController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Catalog module — HTTP API
|--------------------------------------------------------------------------
|
| Base URL:    /api/brands, /api/products
| Middleware:  api, tenant (see Catalog\Provider), staff
| Branch:      the catalog is shop-wide. X-Branch-Id is optional on reads (it is whose stock a row shows) and needed
|              on writes (the audit trail's)
| Path IDs:    ULID ({product})
|
| Spec:        docs/superpowers/specs/2026-12-28-phase-2-catalog-stock-suppliers-design.md §7, §10, §15, §16
|
*/

Route::middleware('staff')->group(function (): void {
    /*
    |----- Reads — START ----------------------------------------------------
    |
    | GET /brands?q=            Every brand (products.view)
    | GET /products             Paged list and search (q, kind, brand_id, stock, archived, page, per_page) (products.view)
    | GET /products/{product}   Show, with the variants (products.view)
    |
    */
    Route::get('brands', [BrandController::class, 'index'])->name('brands.index');
    Route::middleware('branch:optional')->group(function (): void {
        Route::get('products', [ProductController::class, 'index'])->name('products.index');
        Route::get('products/{product}', [ProductController::class, 'show'])->name('products.show');
    });
    /*
    |----- Reads — END ------------------------------------------------------
    */

    /*
    |----- Writes — START (products.manage) ---------------------------------
    |
    | POST  /brands                       Add a brand
    | POST  /products                     Add a product
    | PATCH /products/{product}           Change the fields sent
    | POST  /products/{product}/archive   Hide from the list
    | POST  /products/{product}/restore   Bring back
    |
    */
    Route::middleware('branch')->group(function (): void {
        Route::post('brands', [BrandController::class, 'store'])->name('brands.store');
        Route::post('products', [ProductController::class, 'store'])->name('products.store');
        Route::patch('products/{product}', [ProductController::class, 'update'])->name('products.update');
        Route::post('products/{product}/archive', [ProductArchiveController::class, 'archive'])->name('products.archive');
        Route::post('products/{product}/restore', [ProductArchiveController::class, 'restore'])->name('products.restore');
    });
    /*
    |----- Writes — END -----------------------------------------------------
    */
});
