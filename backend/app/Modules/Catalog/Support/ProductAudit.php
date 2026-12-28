<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Support;

use App\Modules\Catalog\Data\ProductData;
use App\Modules\Catalog\Models\Product;
use BackedEnum;

/** A product as the audit trail keeps it. */
final class ProductAudit
{
    /**
     * @param  list<string>  $fields
     * @return array<string, mixed>
     */
    public static function values(Product $product, array $fields = ProductData::FIELDS): array
    {
        $values = [];

        foreach ($fields as $field) {
            $value = $product->getAttribute($field);
            $values[$field] = $value instanceof BackedEnum ? $value->value : $value;
        }

        return $values;
    }
}
