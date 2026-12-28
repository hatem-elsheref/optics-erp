<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Enums;

/** Spectacle lens design. */
enum LensDesign: string
{
    case SingleVision = 'single_vision';
    case Bifocal = 'bifocal';
    case Progressive = 'progressive';
    case Office = 'office';
}
