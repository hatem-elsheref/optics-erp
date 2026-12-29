<?php

declare(strict_types=1);

namespace App\Modules\Stock\Data;

use App\Modules\Stock\Enums\MovementType;
use InvalidArgumentException;

/**
 * One change to one variant's stock. `quantity` is how many (more than zero); the type says which way. `unitCost` is a
 * decimal string of up to 10 digits and 4 places. Required for an opening, a receipt, a transfer coming in or back and a
 * customer return (MovementType::needsCost). Null takes the branch's average:
 * goods going out carry it, and an `adjustment_in` without a cost comes in at it. A string on the way out is the goods'
 * own cost (a return or a voided receipt), taken back out of the average. `line` is the document line it comes from
 * when one line makes several moves (a receipt line with an odd unit): refusals then name that line, not the move.
 * `withinValue`: an own cost on the way out may take at most what the level is worth (an unlinked supplier return),
 * else `cost_exceeds_stock_value`.
 */
final readonly class Move
{
    /** What a `DECIMAL(14,4)` column holds, never negative. */
    public const UNIT_COST = '/^\d{1,10}(\.\d{1,4})?$/D';

    public string $variantId;

    public function __construct(
        string $variantId,
        public MovementType $type,
        public int $quantity,
        public ?string $unitCost,
        public string $sourceType,
        public string $sourceId,
        public ?string $note = null,
        public ?int $line = null,
        public bool $withinValue = false,
    ) {
        if ($quantity < 1) {
            throw new InvalidArgumentException("Cannot move {$quantity} items.");
        }

        if ($unitCost === null && $type->needsCost()) {
            throw new InvalidArgumentException("A {$type->value} movement needs a unit cost.");
        }

        if ($unitCost !== null && preg_match(self::UNIT_COST, $unitCost) !== 1) {
            throw new InvalidArgumentException("Not a unit cost: {$unitCost}.");
        }

        // As ids are stored: the rows read back are matched to the moves in PHP.
        $this->variantId = strtolower($variantId);
    }
}
