<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Data;

/** Part of what was paid, put against one receipt: `amount` has 2 places and is more than zero. */
final readonly class Allocation
{
    public function __construct(
        public string $receiptId,
        public string $amount,
    ) {}
}
