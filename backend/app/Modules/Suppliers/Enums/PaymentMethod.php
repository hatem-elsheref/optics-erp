<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Enums;

/** How a supplier was paid (spec §7.10). A cheque carries its number and due date. */
enum PaymentMethod: string
{
    case Cash = 'cash';
    case BankTransfer = 'bank_transfer';
    case Instapay = 'instapay';
    case Wallet = 'wallet';
    case Cheque = 'cheque';
}
