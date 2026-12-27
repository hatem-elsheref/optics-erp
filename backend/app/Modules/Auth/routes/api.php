<?php

declare(strict_types=1);

use App\Modules\Auth\Controllers\LoginController;
use App\Modules\Auth\Controllers\LogoutController;
use App\Modules\Auth\Controllers\MeController;
use App\Modules\Auth\Controllers\PasswordController;
use App\Modules\Auth\Controllers\PreferencesController;
use Illuminate\Support\Facades\Route;

// Loaded with the "api" and "tenant" middleware groups and the /api/auth prefix.
Route::post('login', LoginController::class)->name('auth.login');

Route::middleware('staff')->group(function (): void {
    Route::post('logout', LogoutController::class)->name('auth.logout');
    Route::get('me', MeController::class)->name('auth.me');
    Route::put('password', PasswordController::class)->middleware('throttle:own-password')->name('auth.password');
    Route::put('preferences', PreferencesController::class)->name('auth.preferences');
});
