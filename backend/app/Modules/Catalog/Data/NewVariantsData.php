<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Data;

use App\Modules\Catalog\Enums\ProductKind;

/** Variants to add to one product in one go. */
final readonly class NewVariantsData
{
    /**
     * @param  ProductKind  $kind  the kind the variants were validated for
     * @param  list<VariantData>  $variants
     * @param  bool  $fromGrid  a generated power grid: what the product already has is skipped, not refused
     */
    public function __construct(
        public ProductKind $kind,
        public array $variants,
        public bool $fromGrid,
    ) {}
}
