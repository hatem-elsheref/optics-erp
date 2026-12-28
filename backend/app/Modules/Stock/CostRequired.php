<?php

declare(strict_types=1);

namespace App\Modules\Stock;

/**
 * Goods coming in without a cost where the branch holds none and has no average to take: `cost_required`, on field
 * `unit_cost` unless `forField()` says otherwise.
 */
final class CostRequired extends StockRefusal
{
    public function __construct(string $variantId, int $move = 0, string $field = 'unit_cost')
    {
        parent::__construct($variantId, $move, $field, 'cost_required');
    }

    public function forField(string $field): static
    {
        return new self($this->variantId, $this->move, $field);
    }
}
