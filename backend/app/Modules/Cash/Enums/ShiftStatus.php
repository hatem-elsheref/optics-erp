<?php

declare(strict_types=1);

namespace App\Modules\Cash\Enums;

/** A shift is open from its opening until it is counted and closed; a closed shift never changes. */
enum ShiftStatus: string
{
    case Open = 'open';
    case Closed = 'closed';
}
