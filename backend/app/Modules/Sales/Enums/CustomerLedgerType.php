<?php

declare(strict_types=1);

namespace App\Modules\Sales\Enums;

/** What wrote a customer ledger entry, and the sign its amount must have (+ the customer owes more). */
enum CustomerLedgerType: string
{
    case Opening = 'opening';
    case Invoice = 'invoice';
    case Payment = 'payment';
    case PaymentVoid = 'payment_void';
    case Return = 'return';
    case Refund = 'refund';

    /** 1: the amount is positive, -1: negative, 0: either (an opening balance owed or a credit). */
    public function sign(): int
    {
        return match ($this) {
            self::Opening => 0,
            // A refund pays cash back against a credit, so the customer owes that much more again.
            self::Invoice, self::PaymentVoid, self::Refund => 1,
            self::Payment, self::Return => -1,
        };
    }
}
