<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Data;

/** What the supplier list is narrowed to, and its order. */
final readonly class SupplierFilters
{
    public function __construct(
        public ?string $search = null,
        public bool $archived = false,
        public string $sort = 'name',
    ) {}
}
