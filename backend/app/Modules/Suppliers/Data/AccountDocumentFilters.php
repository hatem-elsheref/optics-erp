<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Data;

use Carbon\CarbonImmutable;

/**
 * What the payments and returns lists are narrowed to, and their order. `status` (payments: posted | void) and
 * `receiptId` (returns linked to a receipt) apply to the list that has them.
 */
final readonly class AccountDocumentFilters
{
    public function __construct(
        public string $sort,
        public ?string $supplierId = null,
        public ?string $status = null,
        public ?string $receiptId = null,
        public ?string $search = null,
        public ?CarbonImmutable $from = null,
        public ?CarbonImmutable $to = null,
    ) {}
}
