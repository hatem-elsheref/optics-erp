<?php

declare(strict_types=1);

use App\Modules\Prescriptions\Controllers\ExaminerController;
use App\Modules\Prescriptions\Controllers\PrescriptionController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Prescriptions module — HTTP API
|--------------------------------------------------------------------------
|
| Base URL:    /api
| Middleware:  api, tenant (see Prescriptions\Provider), staff, branch
| Branch:      prescriptions are seen in every branch; recording needs X-Branch-Id, the branch it is recorded and
|              numbered in, and the one whose examiners may be named
| Path IDs:    ULID ({customer}, {prescription})
|
| Spec:        docs/superpowers/specs/2026-12-28-phase-1-customers-prescriptions-design.md §7.3, §7.4, §9, §10, §15, §16
|
| Prescriptions are never changed or removed: there is no PUT, PATCH or DELETE. A mistake is corrected by a new one.
|
*/

Route::middleware(['staff', 'branch'])->group(function (): void {
    /*
    |----- Reads — START ----------------------------------------------------
    |
    | GET /examiners        Who may be named examiner here: [{id, name}] (prescriptions.create)
    |
    */
    Route::get('examiners', ExaminerController::class)->name('examiners.index');
    /*
    |----- Reads — END ------------------------------------------------------
    */

    /*
    |----- Writes — START ---------------------------------------------------
    |
    | POST /customers/{customer}/prescriptions      Record an in-shop exam or an outside prescription (prescriptions.create)
    | POST /prescriptions/{prescription}/correct    Replace it with a corrected one, once (prescriptions.create)
    |
    */
    Route::post('customers/{customer}/prescriptions', [PrescriptionController::class, 'store'])->name('prescriptions.store');
    Route::post('prescriptions/{prescription}/correct', [PrescriptionController::class, 'correct'])->name('prescriptions.correct');
    /*
    |----- Writes — END -----------------------------------------------------
    */
});
