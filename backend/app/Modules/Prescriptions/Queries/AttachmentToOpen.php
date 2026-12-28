<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Queries;

use App\Modules\Prescriptions\Models\PrescriptionAttachment;

/** The attachment a signed URL opens: standing only, else not found. */
final class AttachmentToOpen
{
    public function handle(string $id): PrescriptionAttachment
    {
        return PrescriptionAttachment::query()->standing()->findOrFail($id);
    }
}
