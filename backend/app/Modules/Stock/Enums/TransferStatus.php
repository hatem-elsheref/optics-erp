<?php

declare(strict_types=1);

namespace App\Modules\Stock\Enums;

/** A transfer is sent, then either received at the destination or cancelled at the source; nothing after that. */
enum TransferStatus: string
{
    case Sent = 'sent';
    case Received = 'received';
    case Cancelled = 'cancelled';
}
