<?php

declare(strict_types=1);

namespace App\Modules\Stock\Data;

final readonly class AdjustmentLineData
{
    /**
     * @param  int  $quantity  signed: negative goes out
     * @param  string|null  $unitCost  up to 4 places; null: going out, or coming in at the branch's average
     */
    public function __construct(
        public string $variantId,
        public int $quantity,
        public ?string $unitCost,
    ) {}
}
