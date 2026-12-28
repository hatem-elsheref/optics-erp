<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Enums;

/** The direction a prism's base points. */
enum PrismBase: string
{
    case In = 'in';
    case Out = 'out';
    case Up = 'up';
    case Down = 'down';
}
