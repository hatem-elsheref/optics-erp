<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Enums;

/** Where a prescription came from: an exam in the shop, or a doctor's prescription the customer brought. */
enum Source: string
{
    case InShop = 'in_shop';
    case External = 'external';
}
