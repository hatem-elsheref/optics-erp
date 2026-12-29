<?php

declare(strict_types=1);

namespace App\Modules\Stock;

use App\Modules\Stock\Data\Move;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

/**
 * Goods going out at their own cost would take out more value than the level holds (an unlinked supplier return typed
 * too dear, which would drive the average to zero): `cost_exceeds_stock_value` with `params.max`, the most each unit may
 * cost (what the level is worth ÷ the units, rounded down to 4 places), on field `unit_cost` unless `forField()` says
 * otherwise. Only for moves marked `withinValue`; a voided receipt or a linked return goes at the receipt's cost.
 */
final class CostExceedsStockValue extends StockRefusal
{
    public function __construct(string $variantId, public readonly string $max, int $move = 0, string $field = 'unit_cost')
    {
        parent::__construct($variantId, $move, $field, 'cost_exceeds_stock_value', ['max' => $max]);
    }

    /** Refuses `$move` when its units at `$cost` are worth more than `$held` units at `$average`. */
    public static function check(Move $move, int $held, BigDecimal $average, BigDecimal $cost, int $index): void
    {
        $worth = $average->multipliedBy($held);

        if ($move->withinValue && $cost->multipliedBy($move->quantity)->isGreaterThan($worth)) {
            $max = $worth->dividedBy($move->quantity, 4, RoundingMode::Down);

            throw new self($move->variantId, (string) $max, $move->line ?? $index);
        }
    }

    public function forField(string $field): static
    {
        return new self($this->variantId, $this->max, $this->move, $field);
    }
}
