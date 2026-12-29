<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Data;

use Carbon\CarbonImmutable;

/**
 * Goods to send back to a supplier from the current branch. Linked (`receiptId`): lines take their cost from the
 * receipt and the return the receipt's tax in proportion, so `tax` is null; unlinked: `tax` as entered (0 if none).
 */
final readonly class ReturnData
{
    /** @param  list<ReturnLineData>  $lines  one per variant */
    public function __construct(
        public string $supplierId,
        public ?string $receiptId,
        public CarbonImmutable $returnedOn,
        public string $reason,
        public ?string $tax,
        public array $lines,
        /** The form's ULID, lower case (`ClientRef`); null when not sent. */
        public ?string $clientRef = null,
    ) {}
}
