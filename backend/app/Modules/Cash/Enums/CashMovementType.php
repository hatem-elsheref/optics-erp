<?php

declare(strict_types=1);

namespace App\Modules\Cash\Enums;

/**
 * Why cash moved in or out of the drawer. The opening float is no movement: a shift's expected cash starts at it.
 * Expenses and hand-overs are cashed out from the drawer screen; the others are written by their documents.
 */
enum CashMovementType: string
{
    case SalePayment = 'sale_payment';
    case CustomerPayment = 'customer_payment';
    case Refund = 'refund';
    case Expense = 'expense';
    case Handover = 'handover';
    case SupplierPayment = 'supplier_payment';

    /** +1 into the drawer, −1 out of it. */
    public function sign(): int
    {
        return match ($this) {
            self::SalePayment, self::CustomerPayment => 1,
            self::Refund, self::Expense, self::Handover, self::SupplierPayment => -1,
        };
    }

    /**
     * What a person cashes out by hand, with a reason.
     *
     * @return list<self>
     */
    public static function cashOuts(): array
    {
        return [self::Expense, self::Handover];
    }
}
