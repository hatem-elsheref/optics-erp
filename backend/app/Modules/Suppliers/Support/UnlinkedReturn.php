<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Support;

use App\Modules\Stock\Actions\MoveStock;
use App\Modules\Stock\Data\Move;
use App\Modules\Stock\Enums\MovementType;
use App\Modules\Suppliers\Data\ReturnLineData;
use App\Shared\Http\ApiError;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

/**
 * A return with no receipt (spec §15.3): each line at the cost entered, else at the branch's average as MoveStock reads
 * it under the level's lock; the total is the goods' value to the piaster (half up) plus the tax entered. A cost entered
 * may take out at most what the level is worth (`cost_exceeds_stock_value`, `params.max` per unit).
 */
final class UnlinkedReturn
{
    /** What `DECIMAL(14,2)` holds. */
    private const MAX_MONEY = '999999999999.99';

    /**
     * Makes the moves (one per line) and returns what each took out.
     *
     * @param  list<ReturnLineData>  $lines
     * @return list<ReturnPart>
     */
    public static function parts(MoveStock $moveStock, string $branchId, string $sourceId, array $lines): array
    {
        $moves = array_map(static fn (ReturnLineData $line, int $i): Move => new Move(
            $line->variantId, MovementType::SupplierReturn, $line->quantity, $line->unitCost, 'supplier_return', $sourceId,
            line: $i, withinValue: true,
        ), $lines, array_keys($lines));
        $movements = $moveStock->handle($branchId, $moves);
        $parts = [];

        foreach ($moves as $i => $move) {
            $cost = (string) $movements[$i]->unit_cost;
            $value = BigDecimal::of($cost)->multipliedBy($move->quantity)->toScale(4);
            $parts[] = new ReturnPart($i, null, $move->variantId, $move->quantity, $cost, null, (string) $value);
        }

        return $parts;
    }

    /** @param  list<ReturnPart>  $parts */
    public static function total(array $parts, string $tax): string
    {
        $value = array_reduce($parts, static fn (BigDecimal $sum, ReturnPart $p): BigDecimal => $sum->plus($p->value), BigDecimal::zero());
        $total = $value->toScale(2, RoundingMode::HalfUp)->plus($tax)->toScale(2);

        if ($total->isGreaterThan(self::MAX_MONEY)) {
            ApiError::make('lines', 'max', ['max' => self::MAX_MONEY]);
        }

        return (string) $total;
    }
}
