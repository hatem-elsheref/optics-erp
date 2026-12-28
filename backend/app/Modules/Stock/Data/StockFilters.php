<?php

declare(strict_types=1);

namespace App\Modules\Stock\Data;

use App\Modules\Catalog\Enums\ProductKind;
use App\Modules\Stock\Enums\StockStatus;
use App\Shared\Database\Sort;

final readonly class StockFilters
{
    public function __construct(
        public ?string $search,
        public ?ProductKind $kind,
        public ?string $brandId,
        public ?StockStatus $status,
        public Sort $sort,
    ) {}
}
