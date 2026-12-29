<?php

declare(strict_types=1);

namespace App\Modules\Stock\Data;

final readonly class TransferLineData
{
    /** @param  int  $quantity  how many are sent, more than zero */
    public function __construct(
        public string $variantId,
        public int $quantity,
    ) {}
}
