<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Data;

use App\Modules\Suppliers\Enums\PaymentMethod;
use Carbon\CarbonImmutable;

/**
 * A payment to record. `amount` has at most 2 places and is above zero; the cheque fields are set for a cheque only.
 * `allocations` null: put against the oldest receipts with something left; a list: exactly those (Σ ≤ amount).
 */
final readonly class PaymentData
{
    /** @param  list<Allocation>|null  $allocations */
    public function __construct(
        public string $supplierId,
        public string $amount,
        public PaymentMethod $method,
        public ?string $reference,
        public ?string $chequeNo,
        public ?CarbonImmutable $chequeDueOn,
        public CarbonImmutable $paidOn,
        public ?string $note,
        public ?array $allocations,
        /** The form's ULID, lower case (`ClientRef`); null when not sent. */
        public ?string $clientRef = null,
    ) {}
}
