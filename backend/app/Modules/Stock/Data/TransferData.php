<?php

declare(strict_types=1);

namespace App\Modules\Stock\Data;

/** A transfer to send from the current branch. */
final readonly class TransferData
{
    /** @param  list<TransferLineData>  $lines  one per variant */
    public function __construct(
        public string $toBranchId,
        public ?string $note,
        public array $lines,
        /** The form's ULID, lower case (`ClientRef`); null when not sent. */
        public ?string $clientRef = null,
    ) {}
}
