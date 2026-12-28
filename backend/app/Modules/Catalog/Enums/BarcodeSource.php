<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Enums;

/** Where a variant's barcode came from. */
enum BarcodeSource: string
{
    case Supplier = 'supplier';
    case Generated = 'generated';
}
