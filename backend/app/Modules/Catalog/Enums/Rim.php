<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Enums;

/** How much of the lens a frame surrounds. */
enum Rim: string
{
    case Full = 'full';
    case Half = 'half';
    case Rimless = 'rimless';
}
