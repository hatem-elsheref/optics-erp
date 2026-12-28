<?php

declare(strict_types=1);

use App\Modules\Customers\Controllers\FamilyController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Customers module — families
|--------------------------------------------------------------------------
|
| Base URL:    /api/families
| Middleware:  api, tenant (see Customers\Provider), staff, branch (writes only; the audit trail's branch)
| Path IDs:    ULID ({family}, {customer})
| Members are added from the customer: POST /api/customers/{customer}/family-members.
|
| Spec:        docs/superpowers/specs/2026-12-28-phase-1-customers-prescriptions-design.md §7.1, §7.2, §10, §15
|
*/

Route::middleware(['staff', 'branch'])->group(function (): void {
    /*
    |----- Writes — START ---------------------------------------------------
    |
    | PATCH  /{family}                      Rename, or make another member holder {name?, holder_id?} (customers.manage)
    | DELETE /{family}/members/{customer}   Take a member out; a family of two dissolves → {data: null} (customers.manage)
    |
    */
    Route::patch('{family}', [FamilyController::class, 'update'])->name('families.update');
    Route::delete('{family}/members/{customer}', [FamilyController::class, 'removeMember'])->name('families.members.destroy');
    /*
    |----- Writes — END -----------------------------------------------------
    */
});
