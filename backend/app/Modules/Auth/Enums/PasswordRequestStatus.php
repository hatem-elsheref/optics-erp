<?php

declare(strict_types=1);

namespace App\Modules\Auth\Enums;

enum PasswordRequestStatus: string
{
    /** Waiting for someone who manages staff. */
    case Pending = 'pending';
    /** A new password was set for the person. */
    case Resolved = 'resolved';
    /** Dismissed without a new password. */
    case Cancelled = 'cancelled';
}
