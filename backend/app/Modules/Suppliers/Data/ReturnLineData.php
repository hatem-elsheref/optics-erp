<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Data;

final readonly class ReturnLineData
{
    /** @param  string|null  $unitCost  unlinked only, up to 4 places; null: the branch's average */
    public function __construct(
        public string $variantId,
        public int $quantity,
        public ?string $unitCost = null,
    ) {}
}
