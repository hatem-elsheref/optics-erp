<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Enums;

/** Kept on the shelf, or ordered from the lab per sale (spectacle lenses only). */
enum StockMode: string
{
    case Stocked = 'stocked';
    case Ordered = 'ordered';
}
