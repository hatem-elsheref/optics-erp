<?php

declare(strict_types=1);

namespace App\Modules\Stock;

/**
 * More was asked than the branch holds: `stock_insufficient` with `params.available`, on field `quantity` unless
 * `forField()` says otherwise. `available` is what was left for that move, after the earlier ones of the same call.
 */
final class StockInsufficient extends StockRefusal
{
    public function __construct(string $variantId, public readonly int $available, int $move = 0, string $field = 'quantity')
    {
        parent::__construct($variantId, $move, $field, 'stock_insufficient', ['available' => $available]);
    }

    public function forField(string $field): static
    {
        return new self($this->variantId, $this->available, $this->move, $field);
    }
}
