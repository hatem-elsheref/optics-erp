<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Support;

use App\Modules\Stock\Data\Move;
use App\Modules\Stock\Enums\MovementType;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Modules\Suppliers\Models\GoodsReceiptLine;
use Illuminate\Database\Eloquent\Collection;

/**
 * A receipt's lines as stock moves: per line, its units at the net unit cost and, when it has one, its odd unit at the
 * odd cost (last), each naming the line, so the stock holds exactly what the ledger owes. Posting and voiding both use
 * it; supplier returns take the odd unit last too.
 */
final class ReceiptMoves
{
    /**
     * @param  Collection<int, GoodsReceiptLine>  $lines  in line order
     * @param  list<NetCost>  $costs  one per line
     * @return list<Move>
     */
    public static function of(GoodsReceipt $receipt, Collection $lines, array $costs, MovementType $type, ?string $note = null): array
    {
        $moves = [];

        foreach ($lines->values() as $i => $line) {
            $cost = $costs[$i];
            $regular = $cost->regularUnits($line->quantity);
            $parts = array_filter(
                [[$regular, $cost->unit], [1, $cost->odd]],
                static fn (array $part): bool => $part[0] > 0 && $part[1] !== null,
            );

            foreach ($parts as [$quantity, $unitCost]) {
                $moves[] = new Move(
                    variantId: $line->variant_id,
                    type: $type,
                    quantity: $quantity,
                    unitCost: $unitCost,
                    sourceType: $receipt->getMorphClass(),
                    sourceId: $receipt->id,
                    note: $note,
                    line: $i,
                );
            }
        }

        return $moves;
    }
}
