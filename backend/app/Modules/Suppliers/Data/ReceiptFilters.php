<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Data;

use App\Modules\Suppliers\Enums\PaymentStatus;
use App\Modules\Suppliers\Enums\ReceiptStatus;
use Carbon\CarbonImmutable;

/** What the receipts list is narrowed to, and its order. */
final readonly class ReceiptFilters
{
    /** @param  list<PaymentStatus>  $paymentStatuses  any of them; empty: no filter */
    public function __construct(
        public bool $allBranches = false,
        public ?string $supplierId = null,
        public ?ReceiptStatus $status = null,
        public array $paymentStatuses = [],
        public ?string $search = null,
        public ?CarbonImmutable $from = null,
        public ?CarbonImmutable $to = null,
        public string $sort = '-received_on',
    ) {}
}
