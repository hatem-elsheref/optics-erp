<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Support;

use App\Modules\Stock\Data\Move;
use App\Modules\Stock\Enums\MovementType;

/**
 * Units of one returned line as they leave the stock: `quantity` units, all at `unitCost` except, when `oddUnitCost` is
 * set, one at that cost (a receipt line's odd unit, returned last). `index` is the line of the request; `value` is
 * exactly what they were worth, 4 places.
 */
final readonly class ReturnPart
{
    public function __construct(
        public int $index,
        public ?string $receiptLineId,
        public string $variantId,
        public int $quantity,
        public string $unitCost,
        public ?string $oddUnitCost,
        public string $value,
    ) {}

    /** @return list<Move> the regular units first, then the odd one, each naming the request's line */
    public function moves(string $sourceId): array
    {
        $regular = $this->oddUnitCost === null ? $this->quantity : $this->quantity - 1;
        $moves = [];

        foreach ([[$regular, $this->unitCost], [1, $this->oddUnitCost]] as [$quantity, $cost]) {
            if ($quantity > 0 && $cost !== null) {
                $moves[] = new Move(
                    $this->variantId, MovementType::SupplierReturn, $quantity, $cost, 'supplier_return', $sourceId, line: $this->index,
                );
            }
        }

        return $moves;
    }
}
