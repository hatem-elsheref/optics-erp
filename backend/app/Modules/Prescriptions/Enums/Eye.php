<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Enums;

/** Right (oculus dexter) or left (oculus sinister) eye. */
enum Eye: string
{
    case Od = 'od';
    case Os = 'os';
}
