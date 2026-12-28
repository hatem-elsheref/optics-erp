<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Data;

use App\Modules\Catalog\Enums\ProductKind;

/** A product's own fields as sent. An update changes only those it carried. */
final readonly class ProductData
{
    public const FIELDS = [
        'kind', 'brand_id', 'name', 'description', 'stock_mode', 'price', 'vat_rate', 'eta_item_code', 'unit', 'reorder_point',
        'material', 'rim', 'gender', 'lens_design', 'lens_index', 'coatings', 'replacement', 'pack_size',
    ];

    /** @param  array<string, mixed>  $values  validated, keyed by column; only FIELDS, only those sent */
    public function __construct(public array $values) {}

    /**
     * The fields only some kinds have.
     *
     * @return list<string>
     */
    public static function fieldsOf(ProductKind $kind): array
    {
        return match ($kind) {
            ProductKind::Frame, ProductKind::Sunglasses => ['material', 'rim', 'gender'],
            ProductKind::SpectacleLens => ['lens_design', 'lens_index', 'coatings'],
            ProductKind::ContactLens => ['replacement', 'pack_size'],
            ProductKind::Solution, ProductKind::Accessory => [],
        };
    }

    /**
     * Every field that belongs to some kind.
     *
     * @return list<string>
     */
    public static function kindFields(): array
    {
        return array_values(array_unique(array_merge(...array_map(self::fieldsOf(...), ProductKind::cases()))));
    }
}
