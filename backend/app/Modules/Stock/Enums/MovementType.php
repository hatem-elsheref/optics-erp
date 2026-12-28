<?php

declare(strict_types=1);

namespace App\Modules\Stock\Enums;

enum MovementType: string
{
    case Opening = 'opening';
    case Receipt = 'receipt';
    case SupplierReturn = 'supplier_return';
    case AdjustmentIn = 'adjustment_in';
    case AdjustmentOut = 'adjustment_out';
    case Damaged = 'damaged';
    case ReceiptVoid = 'receipt_void';

    /** True when it adds stock. */
    public function isInbound(): bool
    {
        return match ($this) {
            self::Opening, self::Receipt, self::AdjustmentIn => true,
            self::SupplierReturn, self::AdjustmentOut, self::Damaged, self::ReceiptVoid => false,
        };
    }
}
