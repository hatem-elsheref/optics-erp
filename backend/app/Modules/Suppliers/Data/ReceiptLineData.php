<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Data;

final readonly class ReceiptLineData
{
    /** @param  string  $unitCost  per unit, before tax and the header discount, up to 4 places */
    public function __construct(
        public string $variantId,
        public int $quantity,
        public string $unitCost,
    ) {}
}
