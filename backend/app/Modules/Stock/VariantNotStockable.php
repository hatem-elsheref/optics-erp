<?php

declare(strict_types=1);

namespace App\Modules\Stock;

/**
 * The variant takes no such move, on field `variant_id`: `product_ordered_no_stock` (holds no stock at all),
 * `product_archived` or `variant_archived` (nothing more comes in; what is there may still go out).
 */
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
