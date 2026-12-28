<?php

declare(strict_types=1);

namespace App\Modules\Customers\Data;

/** What the customer list is narrowed to (null leaves that side open), and its order. */
final readonly class CustomerFilters
{
    /** @param  'overdue'|'this_month'|null  $due */
    public function __construct(
        public ?string $search = null,
        public ?string $due = null,
        public ?bool $hasFamily = null,
        public bool $archived = false,
        public string $sort = '-created_at',
    ) {}
}
