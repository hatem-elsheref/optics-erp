<?php

declare(strict_types=1);

use App\Modules\Auth\Controllers\ExportUsersController;
use App\Modules\Auth\Controllers\PermissionCatalogueController;
use App\Modules\Auth\Controllers\RoleController;
use App\Modules\Auth\Controllers\UserActivationController;
use App\Modules\Auth\Controllers\UserController;
use App\Modules\Auth\Controllers\UserPasswordController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Auth module — staff administration HTTP API
|--------------------------------------------------------------------------
|
| Base URL:    /api
| Middleware:  api, tenant (see Auth\Provider), staff
| Branch:      tenant-wide: no `branch` middleware
| Path IDs:    ULID ({role}, {user})
|
| Spec:        docs/superpowers/specs/2026-12-27-phase-0-foundation-design.md §7.3, §7.4, §8, §9, §10
|
*/

Route::middleware('staff')->group(function (): void {
    /*
    |----- Staff — START ----------------------------------------------------
    |
    | All take users.manage. Without branches.all: only people who work inside the actor's own branches, and in
    | at least one (GET otherwise is 404, a write is 422 beyond_own). Only an owner writes to an owner.
    |
    | GET    /users                      Cursor list (q, role_id, branch_id, status, sort, per_page, cursor)
    | GET    /users/export               The same filters and sort as CSV
    | POST   /users                      Create
    | GET    /users/{user}               Show
    | PUT    /users/{user}               Full replace, password excepted
    | POST   /users/{user}/activate      Switch on (counts against max_users)
    | POST   /users/{user}/deactivate    Switch off and sign out
    | PUT    /users/{user}/password      Set another's password and sign them out
    |
    */
    Route::get('users', [UserController::class, 'index'])->name('users.index');
    Route::post('users', [UserController::class, 'store'])->name('users.store');
    Route::get('users/export', ExportUsersController::class)->name('users.export');
    Route::get('users/{user}', [UserController::class, 'show'])->name('users.show');
    Route::put('users/{user}', [UserController::class, 'update'])->name('users.update');
    Route::post('users/{user}/activate', [UserActivationController::class, 'activate'])->name('users.activate');
    Route::post('users/{user}/deactivate', [UserActivationController::class, 'deactivate'])->name('users.deactivate');
    Route::put('users/{user}/password', UserPasswordController::class)->name('users.password');
    /*
    |----- Staff — END ------------------------------------------------------
    */

    /*
    |----- Roles and permissions — START ------------------------------------
    |
    | Reading takes roles.manage or users.manage; writing takes roles.manage and branches.all.
    |
    | GET    /permissions     The permission catalogue, grouped
    | GET    /roles           Cursor list with users_count (q, per_page, cursor)
    | POST   /roles           Create
    | GET    /roles/{role}    Show
    | PUT    /roles/{role}    Full replace (never the owner role)
    | DELETE /roles/{role}    Delete (never the owner role, one in use, or one holding more than the actor)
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
