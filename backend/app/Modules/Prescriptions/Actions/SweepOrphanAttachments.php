<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Actions;

use App\Modules\Prescriptions\Models\PrescriptionAttachment;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Storage;

/**
 * In the current tenant, deletes (row, then file) the prescription form's uploads never linked within 24 hours, and
 * attachments removed more than 30 days ago. Customer documents and linked photos are never orphans. Each row goes by
 * a delete that re-checks the conditions, so one linked meanwhile stays. Not audited: nobody did it.
 */
final class SweepOrphanAttachments
{
    public const PENDING_HOURS = 24;

    public const REMOVED_DAYS = 30;

    /** @return int how many were deleted */
    public function handle(): int
    {
        $swept = 0;

        PrescriptionAttachment::query()->where(fn (Builder $query) => $this->sweepable($query))
            ->select(['id', 'path'])
            ->chunkById(200, function ($attachments) use (&$swept): void {
                foreach ($attachments as $attachment) {
                    $deleted = PrescriptionAttachment::query()->whereKey($attachment->id)
                        ->where(fn (Builder $query) => $this->sweepable($query))
                        ->delete();

                    if ($deleted === 1) {
                        Storage::disk(PrescriptionAttachment::DISK)->delete($attachment->path);
                        $swept++;
                    }
                }
            });

        return $swept;
    }

    /** @param  Builder<PrescriptionAttachment>  $query */
    private function sweepable(Builder $query): void
    {
        $query->where(fn (Builder $orphans) => $orphans->where('pending', true)
            ->whereNull('prescription_id')
            ->whereNull('removed_at')
            ->where('created_at', '<', now()->subHours(self::PENDING_HOURS)))
            ->orWhere('removed_at', '<', now()->subDays(self::REMOVED_DAYS));
    }
}
