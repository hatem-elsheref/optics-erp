<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Enums;

/** What wrote a supplier ledger entry, and the sign its amount must have (+ the shop owes more). */
enum LedgerType: string
{
    case Opening = 'opening';
    case Receipt = 'receipt';
    case ReceiptVoid = 'receipt_void';
    case Return = 'return';
    case Payment = 'payment';
    case PaymentVoid = 'payment_void';

    /** 1: the amount is positive, -1: negative, 0: either (an opening balance owed or a credit). */
    public function sign(): int
    {
        return match ($this) {
            self::Opening => 0,
            self::Receipt, self::PaymentVoid => 1,
            self::ReceiptVoid, self::Return, self::Payment => -1,
        };
    }
}
