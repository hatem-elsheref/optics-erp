<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Data;

use Illuminate\Http\UploadedFile;

/** An upload as validated: the file, and where it goes (a prescription, the form's pending list, or the customer). */
final readonly class AttachmentData
{
    public function __construct(
        public UploadedFile $file,
        public ?string $prescriptionId,
        public bool $pending,
    ) {}
}
