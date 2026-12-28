<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Enums;

/** How often a contact lens is replaced. */
enum Replacement: string
{
    case Daily = 'daily';
    case Biweekly = 'biweekly';
    case Monthly = 'monthly';
    case Quarterly = 'quarterly';
    case Yearly = 'yearly';
}
