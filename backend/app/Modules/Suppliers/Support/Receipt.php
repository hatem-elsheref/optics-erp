<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Support;

use Brick\Math\BigDecimal;

/** A receipt as AllocatePayments reads it, locked: what is left to pay on it. */
final readonly class Receipt
{
    public function __construct(
        public string $id,
        public string $number,
        public bool $posted,
        public string $receivedOn,
        public BigDecimal $left,
    ) {}
}
