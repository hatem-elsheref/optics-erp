<?php

declare(strict_types=1);

namespace App\Modules\Branches\Enums;

/** A shop sells and records prescriptions; a warehouse only holds stock. */
enum BranchKind: string
{
    case Shop = 'shop';
    case Warehouse = 'warehouse';
}
