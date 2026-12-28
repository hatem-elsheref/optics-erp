<?php

declare(strict_types=1);

use App\Modules\Prescriptions\Controllers\AttachmentController;
use App\Modules\Prescriptions\Controllers\CompareController;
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
| Path IDs:    ULID ({customer}, {prescription}, {attachment}; a removed attachment is not found)
|
| Spec:        docs/superpowers/specs/2026-12-28-phase-1-customers-prescriptions-design.md §7.3, §7.4, §9, §10, §15, §16
|
| Prescriptions are never changed or removed: there is no PUT, PATCH or DELETE (405). A mistake is corrected by a new one.
| Attachments live beside them: added before saving (pending), later, or to the customer alone; removed softly.
| Files:       GET /files/attachments/{attachment} (signed, no session) — see Prescriptions\Provider
|
*/

Route::middleware('staff')->group(function (): void {
    /*
    |----- Reads (tenant-wide) — START -----------------------------------------
    |
    | GET /customers/{customer}/prescriptions   History, newest exam first, paged, with lines (customers.view)
    | GET /prescriptions/compare?a=&b=          Two of one customer's, with per-value deltas from a to b (customers.view)
    | GET /prescriptions/{prescription}         One, with its lines, customer and standing attachments (customers.view)
    | GET /customers/{customer}/attachments     Documents and linked photos, newest first, paged; ?prescription_id=
    |                                           (customers.view)
    | GET /attachments/{attachment}/url         {url, expires_at}: a signed link valid 5 minutes (customers.view)
    |
    */
    Route::get('customers/{customer}/prescriptions', [PrescriptionController::class, 'index'])->name('prescriptions.index');
    Route::get('prescriptions/compare', CompareController::class)->name('prescriptions.compare');
    Route::get('prescriptions/{prescription}', [PrescriptionController::class, 'show'])->name('prescriptions.show');
    Route::get('customers/{customer}/attachments', [AttachmentController::class, 'index'])->name('attachments.index');
    Route::get('attachments/{attachment}/url', [AttachmentController::class, 'url'])->name('attachments.url');
    /*
    |----- Reads — END ------------------------------------------------------
    */
});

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
    | POST /customers/{customer}/attachments        Upload (multipart): file, prescription_id? | pending? (prescriptions.create;
    |                                               30 a minute per person and shop)
    | DELETE /attachments/{attachment}              Remove softly (prescriptions.create)
    |
    */
    Route::post('customers/{customer}/prescriptions', [PrescriptionController::class, 'store'])->name('prescriptions.store');
    Route::post('prescriptions/{prescription}/correct', [PrescriptionController::class, 'correct'])->name('prescriptions.correct');
    Route::post('customers/{customer}/attachments', [AttachmentController::class, 'store'])
        ->middleware('throttle:attachments')
        ->name('attachments.store');
    Route::delete('attachments/{attachment}', [AttachmentController::class, 'destroy'])->name('attachments.destroy');
    /*
    |----- Writes — END -----------------------------------------------------
    */
});
