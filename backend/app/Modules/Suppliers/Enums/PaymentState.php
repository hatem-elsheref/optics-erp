<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Enums;

/** A supplier payment stands (`posted`) or was voided; a void one keeps no allocation. */
enum PaymentState: string
{
    case Posted = 'posted';
    case Void = 'void';
}
