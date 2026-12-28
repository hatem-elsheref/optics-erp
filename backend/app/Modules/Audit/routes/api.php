<?php

declare(strict_types=1);

use App\Modules\Audit\Controllers\ExportAuditEventsController;
use App\Modules\Audit\Controllers\ListAuditEventsController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Audit module — HTTP API
|--------------------------------------------------------------------------
|
| Base URL:    /api
| Middleware:  api, tenant (see Audit\Provider), staff
| Branch:      tenant-wide: no `branch` middleware; ?branch_id= filters
|
| Spec:        docs/superpowers/specs/2026-12-27-phase-0-foundation-design.md §7.5, §8
|
*/

Route::middleware('staff')->group(function (): void {
    /*
    |----- Audit trail — START ----------------------------------------------
    |
    | Read only; takes audit.view. Newest first, 50 a page. An event is of a branch by branch_id or branch_ids (the
    | branches of the person a user.* or auth.* event is about). Without branches.all: only events of the actor's
    | assigned branches, those with neither hidden, and ?branch_id= outside them is 403 branch_forbidden.
    |
    | GET    /audit-events    Paged list (branch_id, actor_id, event, subject_type, subject_id, from, to, page, per_page).
    |                         subject_type=customer also brings prescription, attachment and family events naming that
    |                         customer in data.customer_id (the customer page's activity).
    |                         from/to: YYYY-MM-DD (a whole Africa/Cairo day) or YYYY-MM-DDTHH:MM:SS+HH:MM; both inclusive.
    | GET    /audit/export    The same filters and visibility as CSV. Writes no audit event.
    |
    */
    Route::get('audit-events', ListAuditEventsController::class)->name('audit-events.index');
    Route::get('audit/export', ExportAuditEventsController::class)->name('audit-events.export');
    /*
    |----- Audit trail — END ------------------------------------------------
    */
});
