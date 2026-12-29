<?php

declare(strict_types=1);

namespace App\Modules\Sales\Enums;

/** Where an invoice's money stands: nothing paid, some, all; or everything sold came back. */
enum InvoiceStatus: string
{
    case Unpaid = 'unpaid';
    case Partial = 'partial';
    case Paid = 'paid';
    case Returned = 'returned';
}
