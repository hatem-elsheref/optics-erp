<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions;

use App\Modules\Prescriptions\Console\SweepAttachmentsCommand;
use App\Modules\Prescriptions\Controllers\AttachmentFileController;
use App\Modules\Prescriptions\Models\Prescription;
use App\Modules\Prescriptions\Models\PrescriptionAttachment;
use App\Modules\Prescriptions\Policies\AttachmentPolicy;
use App\Modules\Prescriptions\Policies\PrescriptionPolicy;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

/** Prescriptions: in-shop exams and outside prescriptions, their lines, corrections and attachments. */
final class Provider extends ServiceProvider
{
    public const UPLOADS_PER_MINUTE = 30;

    public function boot(): void
    {
        Gate::policy(Prescription::class, PrescriptionPolicy::class);
        Gate::policy(PrescriptionAttachment::class, AttachmentPolicy::class);

        // Each upload is decoded and re-encoded: a borrowed session cannot keep the server busy. Per shop and person.
        RateLimiter::for('attachments', static fn (Request $request) => Limit::perMinute(self::UPLOADS_PER_MINUTE)
            ->by(tenant()->getTenantKey().'|'.$request->user()?->getAuthIdentifier()));

        // A removed attachment is not found.
        Route::bind('attachment', fn (string $id) => PrescriptionAttachment::query()->standing()->findOrFail($id));

        Route::middleware(['api', 'tenant'])->prefix('api')->group(__DIR__.'/routes/api.php');

        // Opened by a signed URL (GET /api/attachments/{id}/url), in a new tab or an <img>: the shop by its host, no
        // session. The signature covers the host, the id and the expiry; the id is looked up only after it is checked.
        Route::middleware(['tenant', 'signed'])
            ->get('files/attachments/{attachment}', AttachmentFileController::class)
            ->name('files.attachment');

        if ($this->app->runningInConsole()) {
            $this->commands([SweepAttachmentsCommand::class]);
        }
    }
}
