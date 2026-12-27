<?php

declare(strict_types=1);

use App\Modules\Auth\Controllers\PermissionCatalogueController;
use App\Modules\Auth\Controllers\RoleController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Auth module — staff administration HTTP API
|--------------------------------------------------------------------------
|
| Base URL:    /api
| Middleware:  api, tenant (see Auth\Provider), staff
| Branch:      tenant-wide: no `branch` middleware
| Path IDs:    ULID ({role})
|
| Spec:        docs/superpowers/specs/2026-12-27-phase-0-foundation-design.md §7.3, §8, §10
|
*/

Route::middleware('staff')->group(function (): void {
    /*
    |----- Roles and permissions — START ------------------------------------
    |
    | Reading takes roles.manage or users.manage; writing takes roles.manage and branches.all.
    |
    | GET    /permissions     The permission catalogue, grouped
    | GET    /roles           Cursor list with users_count (per_page, cursor)
    | POST   /roles           Create
    | GET    /roles/{role}    Show
    | PUT    /roles/{role}    Full replace (never the owner role)
    | DELETE /roles/{role}    Delete (never the owner role, nor one in use)
    |
    */
    Route::get('permissions', PermissionCatalogueController::class)->name('permissions.index');
    Route::get('roles', [RoleController::class, 'index'])->name('roles.index');
    Route::post('roles', [RoleController::class, 'store'])->name('roles.store');
    Route::get('roles/{role}', [RoleController::class, 'show'])->name('roles.show');
    Route::put('roles/{role}', [RoleController::class, 'update'])->name('roles.update');
    Route::delete('roles/{role}', [RoleController::class, 'destroy'])->name('roles.destroy');
    /*
    |----- Roles and permissions — END --------------------------------------
    */
});
