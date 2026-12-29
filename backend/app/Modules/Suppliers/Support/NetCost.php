<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Support;

/**
 * What one receipt line's units came in at, after the header discount: every unit at `unit`, except, when `odd` is
 * set, one unit at `odd` (the last unit of the line). Both 4 places. Σ over a receipt is exactly subtotal − discount.
 */
final readonly class NetCost
{
    public function __construct(
        public string $unit,
        public ?string $odd = null,
    ) {}

    /** The units at `unit`: all of them, or all but the odd one. */
    public function regularUnits(int $quantity): int
    {
        return $this->odd === null ? $quantity : $quantity - 1;
    }
}
