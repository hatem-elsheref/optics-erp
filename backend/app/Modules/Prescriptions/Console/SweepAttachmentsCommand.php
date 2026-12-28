<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Console;

use App\Modules\Prescriptions\Actions\SweepOrphanAttachments;
use Illuminate\Console\Command;

/** Runs SweepOrphanAttachments in every shop. Scheduled hourly (routes/console.php). */
final class SweepAttachmentsCommand extends Command
{
    protected $signature = 'prescriptions:sweep-attachments';

    protected $description = 'Delete never-linked prescription uploads (24 h) and removed attachments (30 days) in every shop';

    public function handle(SweepOrphanAttachments $sweep): int
    {
        $swept = 0;
        tenancy()->runForMultiple(null, function () use ($sweep, &$swept): void {
            $swept += $sweep->handle();
        });

        $this->info("Swept {$swept} attachment(s).");

        return self::SUCCESS;
    }
}
