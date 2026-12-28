<?php

declare(strict_types=1);

namespace App\Modules\Stock;

/** The variant's product holds no stock: `product_ordered_no_stock` or `product_archived`, on field `variant_id`. */
final class VariantNotStockable extends StockRefusal
{
    public function __construct(string $variantId, string $code, int $move = 0, string $field = 'variant_id')
    {
        parent::__construct($variantId, $move, $field, $code);
    }

    public function forField(string $field): static
    {
        return new self($this->variantId, $this->errorCode, $this->move, $field);
    }
}
