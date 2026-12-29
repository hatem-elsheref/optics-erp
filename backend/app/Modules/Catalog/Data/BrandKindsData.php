<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Data;

use App\Modules\Catalog\Enums\ProductKind;

/** The product kinds a brand is for, replacing those it had. */
final readonly class BrandKindsData
{
    /** @param  list<ProductKind>  $kinds  at least one, each once */
    public function __construct(public array $kinds) {}
}
