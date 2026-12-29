<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Enums;

use Brick\Math\BigDecimal;

/** How much of a posted receipt is paid: computed from `paid` and `total`, never stored. */
enum PaymentStatus: string
{
    case Unpaid = 'unpaid';
    case Partial = 'partial';
    case Paid = 'paid';

    /** Nothing left (a free receipt included) is paid; something paid and something left is partial. */
    public static function of(string $total, string $paid): self
    {
        $left = BigDecimal::of($total)->minus($paid);

        return match (true) {
            ! $left->isPositive() => self::Paid,
            BigDecimal::of($paid)->isPositive() => self::Partial,
            default => self::Unpaid,
        };
    }
}
