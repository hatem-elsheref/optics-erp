<?php

declare(strict_types=1);

namespace App\Modules\Stock\Data;

use App\Modules\Stock\Enums\MovementType;
use InvalidArgumentException;

/**
 * One change to one variant's stock. `quantity` is how many (more than zero); the type says which way. `unitCost` is a
 * decimal string of up to 4 places: required on the way in; on the way out null carries the branch's average, and a
 * string is the goods' own cost (a return or a voided receipt), taken back out of the average.
 */
final readonly class Move
{
    public string $variantId;

    public function __construct(
        string $variantId,
        public MovementType $type,
        public int $quantity,
        public ?string $unitCost,
        public string $sourceType,
        public string $sourceId,
        public ?string $note = null,
    ) {
        if ($quantity < 1) {
            throw new InvalidArgumentException("Cannot move {$quantity} items.");
        }

        if ($unitCost === null && $type->isInbound()) {
            throw new InvalidArgumentException("A {$type->value} movement needs a unit cost.");
        }

        if ($unitCost !== null && preg_match('/^\d+(\.\d{1,4})?$/D', $unitCost) !== 1) {
            throw new InvalidArgumentException("Not a unit cost: {$unitCost}.");
        }

        // As ids are stored: the rows read back are matched to the moves in PHP.
        $this->variantId = strtolower($variantId);
    }
}
