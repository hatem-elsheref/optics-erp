<?php

declare(strict_types=1);

use App\Modules\Catalog\Controllers\BarcodeController;
use App\Modules\Catalog\Controllers\BrandController;
use App\Modules\Catalog\Controllers\ProductArchiveController;
use App\Modules\Catalog\Controllers\ProductController;
use App\Modules\Catalog\Controllers\VariantController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Catalog module — HTTP API
|--------------------------------------------------------------------------
|
| Base URL:    /api/brands, /api/products, /api/variants
| Middleware:  api, tenant (see Catalog\Provider), staff
| Branch:      the catalog is shop-wide. X-Branch-Id is optional on reads (it is whose stock a row shows) and needed
|              on writes (the audit trail's)
| Path IDs:    ULID ({brand}, {product}, {variant})
|
| Spec:        docs/superpowers/specs/2026-12-28-phase-2-catalog-stock-suppliers-design.md §7, §10, §15, §16
|
*/

Route::middleware('staff')->group(function (): void {
    /*
    |----- Reads — START ----------------------------------------------------
    |
    | GET /brands?q=&kind=      Every brand with its kinds; with kind, those for it (products.view)
    | GET /products             Paged list and search (q, kind, brand_id, stock, archived, page, per_page) (products.view)
    | GET /products/{product}   Show, with the variants (products.view)
    | GET /variants?ids=a,b     These variants (at most 200), each with its product, for labels (products.view)
    | GET /variants/lookup      The variant with this exact barcode (?barcode=), for scanners (products.view)
    |
    */
    Route::get('brands', [BrandController::class, 'index'])->name('brands.index');
    Route::get('variants', [VariantController::class, 'index'])->name('variants.index');
    Route::middleware('branch:optional')->group(function (): void {
        Route::get('products', [ProductController::class, 'index'])->name('products.index');
        Route::get('products/{product}', [ProductController::class, 'show'])->name('products.show');
        Route::get('variants/lookup', [BarcodeController::class, 'lookup'])->name('variants.lookup');
    });
    /*
    |----- Reads — END ------------------------------------------------------
    */

    /*
    |----- Writes — START (products.manage) ---------------------------------
    |
    | POST  /brands                       Add a brand {name, kinds[]}
    | PATCH /brands/{brand}               Replace its kinds {kinds[]}
    | POST  /products                     Add a product
    | PATCH /products/{product}           Change the fields sent
    | POST  /products/{product}/archive   Hide from the list
    | POST  /products/{product}/restore   Bring back
    | POST  /products/{product}/variants  Add variants: {variants: [...]} or, for lenses, {grid: {...}}
    | PATCH /variants/{variant}           Change the fields sent
    | POST  /variants/barcodes            Give barcodes to the variants without one ({product_id?})
    |
    */
    Route::middleware('branch')->group(function (): void {
        Route::post('brands', [BrandController::class, 'store'])->name('brands.store');
        Route::patch('brands/{brand}', [BrandController::class, 'update'])->name('brands.update');
        Route::post('products', [ProductController::class, 'store'])->name('products.store');
        Route::patch('products/{product}', [ProductController::class, 'update'])->name('products.update');
        Route::post('products/{product}/archive', [ProductArchiveController::class, 'archive'])->name('products.archive');
        Route::post('products/{product}/restore', [ProductArchiveController::class, 'restore'])->name('products.restore');
        Route::post('products/{product}/variants', [VariantController::class, 'store'])->name('products.variants.store');
        Route::patch('variants/{variant}', [VariantController::class, 'update'])->name('variants.update');
        Route::post('variants/barcodes', [BarcodeController::class, 'generate'])->name('variants.barcodes');
    });
    /*
    |----- Writes — END -----------------------------------------------------
    */
});
