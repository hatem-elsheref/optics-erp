<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Data;

use App\Modules\Catalog\Enums\ProductKind;

/** What the product list is narrowed to; null leaves that side open. */
final readonly class ProductFilters
{
    /** @param  'in'|'low'|'out'|null  $stock  in the current branch */
    public function __construct(
        public ?string $search = null,
        public ?ProductKind $kind = null,
        public ?string $brandId = null,
        public ?string $stock = null,
        public bool $archived = false,
    ) {}
}
