<?php

declare(strict_types=1);

use App\Modules\Auth\Controllers\ExportUsersController;
use App\Modules\Auth\Controllers\PasswordRequestController;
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
| Path IDs:    ULID ({role}, {user}, {passwordRequest})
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
    | GET    /users                      Paged list (q, role_id, branch_id, status, sort, page, per_page)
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
    |----- Forgot-password requests — START ---------------------------------
    |
    | users.manage, over the same people as the staff list; an owner's only for an owner. Answered by
    | PUT /users/{user}/password (marks it resolved) or dismissed here.
    |
    | GET    /password-requests                          Pending, newest first (page, per_page)
    | POST   /password-requests/{passwordRequest}/dismiss Close without a new password
    |
    */
    Route::get('password-requests', [PasswordRequestController::class, 'index'])->name('password-requests.index');
    Route::post('password-requests/{passwordRequest}/dismiss', [PasswordRequestController::class, 'dismiss'])
        ->name('password-requests.dismiss');
    /*
    |----- Forgot-password requests — END -----------------------------------
    */

    /*
    |----- Roles and permissions — START ------------------------------------
    |
    | Reading takes roles.manage or users.manage; writing takes roles.manage and branches.all.
    |
    | GET    /permissions     The permission catalogue, grouped
    | GET    /roles           Paged list with users_count (q, page, per_page)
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
