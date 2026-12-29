<?php

declare(strict_types=1);

namespace App\Modules\Sales\Enums;

/** What an invoice line sells: stocked goods (a variant), or a service with no stock. Part B adds `lens_order`. */
enum InvoiceLineType: string
{
    case Product = 'product';
    case Service = 'service';
}
