<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Data;

use App\Modules\Catalog\Enums\ProductKind;

/** A new brand: its name and the product kinds it is for. */
final readonly class BrandData
{
    /** @param  list<ProductKind>  $kinds  at least one, each once */
    public function __construct(public string $name, public array $kinds) {}

    /**
     * The kinds as stored, in ProductKind's order.
     *
     * @param  list<ProductKind>  $kinds
     * @return list<string>
     */
    public static function values(array $kinds): array
    {
        return array_values(array_filter(
            array_column(ProductKind::cases(), 'value'),
            fn (string $kind) => in_array(ProductKind::from($kind), $kinds, true),
        ));
    }
}
