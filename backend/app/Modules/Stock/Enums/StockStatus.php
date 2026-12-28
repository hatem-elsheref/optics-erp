<?php

declare(strict_types=1);

namespace App\Modules\Stock\Enums;

/**
 * How a branch stands on a variant, as the catalog's `stock` filter counts it: `out` nothing is there; `low` a variant
 * still in use has some, at or under its reorder point; `in` otherwise. The list's `?status=in` includes the low ones.
 */
enum StockStatus: string
{
    case In = 'in';
    case Low = 'low';
    case Out = 'out';

    public static function of(int $quantity, ?int $reorderPoint, bool $archived): self
    {
        return match (true) {
            $quantity === 0 => self::Out,
            ! $archived && $reorderPoint !== null && $quantity <= $reorderPoint => self::Low,
            default => self::In,
        };
    }
}
