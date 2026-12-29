<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Enums;

use Brick\Math\BigDecimal;

/** How much of a posted receipt is paid: computed from `total`, `paid` and `returned`, never stored. */
enum PaymentStatus: string
{
    case Unpaid = 'unpaid';
    case Partial = 'partial';
    case Paid = 'paid';

    /**
     * Left = total − paid − returned (linked supplier returns lower it). Nothing left (a free or wholly returned receipt
     * included) is paid; something paid and something left is partial.
     */
    public static function of(string $total, string $paid, string $returned = '0'): self
    {
        $left = BigDecimal::of($total)->minus($paid)->minus($returned);

        return match (true) {
            ! $left->isPositive() => self::Paid,
            BigDecimal::of($paid)->isPositive() => self::Partial,
            default => self::Unpaid,
        };
    }
}
