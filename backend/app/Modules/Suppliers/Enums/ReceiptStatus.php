<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Enums;

/** A goods receipt: a draft moves nothing; posted, it has moved stock and the account; void, it was reversed. */
enum ReceiptStatus: string
{
    case Draft = 'draft';
    case Posted = 'posted';
    case Void = 'void';
}
