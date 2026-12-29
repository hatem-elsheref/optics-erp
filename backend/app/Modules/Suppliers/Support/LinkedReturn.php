<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Support;

use App\Modules\Suppliers\Data\ReturnLineData;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Modules\Suppliers\Models\GoodsReceiptLine;
use App\Shared\Http\ApiError;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * A return linked to a posted receipt (spec §15.3): each unit goes back at the cost it came in at (`net_unit_cost`, the
 * line's odd unit last), and the money follows the receipt: what all its returns took back so far is their stock value ×
 * total / (subtotal − discount), rounded half up to the piaster, and exactly the total once every unit is back. Each
 * return takes the difference, so partial returns add up and a whole return undoes the receipt to the piaster.
 */
final class LinkedReturn
{
    /** @var array<string, array{qty: int, value: string}> per receipt line: returned so far */
    private array $returned;

    /** @param  Collection<int, GoodsReceiptLine>  $lines  the receipt's lines, in order */
    private function __construct(private readonly GoodsReceipt $receipt, private readonly Collection $lines)
    {
        // Every return to this receipt locks it first (the caller holds it), so these sums cannot move.
        $rows = self::backSoFar($receipt->id)->sharedLock()
            ->get(['l.goods_receipt_line_id as line', DB::raw('sum(l.quantity) as qty'), DB::raw('sum(l.value) as value')]);
        $this->returned = [];

        foreach ($rows as $row) {
            $this->returned[(string) $row->line] = ['qty' => (int) $row->qty, 'value' => (string) $row->value];
        }
    }

    /**
     * How many units of each line of the receipt went back so far (a read, no lock): one grouped query.
     *
     * @return array<string, int> receipt line id → units returned
     */
    public static function quantitiesBack(string $receiptId): array
    {
        return self::backSoFar($receiptId)
            ->pluck(DB::raw('sum(l.quantity) as qty'), 'l.goods_receipt_line_id')
            ->map(fn (mixed $qty): int => (int) $qty)
            ->all();
    }

    /** The receipt's return lines, grouped by the receipt line they took from. */
    private static function backSoFar(string $receiptId): Builder
    {
        return DB::table('supplier_return_lines as l')
            ->join('supplier_returns as r', 'r.id', '=', 'l.supplier_return_id')
            ->where('r.goods_receipt_id', $receiptId)
            ->groupBy('l.goods_receipt_line_id');
    }

    /** For a receipt locked by the caller. */
    public static function of(GoodsReceipt $receipt): self
    {
        return new self($receipt, GoodsReceiptLine::query()->where('goods_receipt_id', $receipt->id)->orderBy('id')->get());
    }

    /**
     * Which receipt lines the wanted units come from, line after line; more than is left of a variant is
     * `return_exceeds_receipt` (`params.available`) on `lines.<i>.quantity`.
     *
     * @param  list<ReturnLineData>  $wanted
     * @return list<ReturnPart>
     */
    public function parts(array $wanted): array
    {
        $parts = [];

        foreach ($wanted as $i => $line) {
            $variantId = strtolower($line->variantId);
            $from = $this->lines->filter(fn (GoodsReceiptLine $l): bool => $l->variant_id === $variantId)->values();
            $available = (int) $from->sum(fn (GoodsReceiptLine $l): int => $l->quantity - $this->qtyBack($l));

            if ($line->quantity > $available) {
                ApiError::make("lines.{$i}.quantity", 'return_exceeds_receipt', ['available' => $available]);
            }

            $need = $line->quantity;

            foreach ($from as $receiptLine) {
                $take = min($need, $receiptLine->quantity - $this->qtyBack($receiptLine));

                if ($take > 0) {
                    $parts[] = $this->part($i, $receiptLine, $take);
                    $need -= $take;
                }
            }
        }

        return $parts;
    }

    /**
     * What this return takes off the supplier's balance, given what its parts are worth.
     *
     * @param  list<ReturnPart>  $parts
     */
    public function total(array $parts): string
    {
        $before = array_sum(array_map(fn (array $r): int => $r['qty'], $this->returned));
        $now = array_sum(array_map(fn (ReturnPart $part): int => $part->quantity, $parts));
        $received = (int) $this->lines->sum('quantity');
        $total = BigDecimal::of($this->receipt->total);

        if ($before + $now === $received) {
            return (string) $total->minus($this->receipt->returned)->toScale(2);
        }

        $base = BigDecimal::of($this->receipt->subtotal)->minus($this->receipt->discount);

        if (! $base->isPositive()) {
            return '0.00';
        }

        $value = array_reduce($this->returned, fn (BigDecimal $sum, array $r): BigDecimal => $sum->plus($r['value']), BigDecimal::zero());
        $value = array_reduce($parts, fn (BigDecimal $sum, ReturnPart $part): BigDecimal => $sum->plus($part->value), $value);
        $soFar = $value->multipliedBy($total)->dividedBy($base, 2, RoundingMode::HalfUp);

        return (string) $soFar->minus($this->receipt->returned)->toScale(2);
    }

    private function qtyBack(GoodsReceiptLine $line): int
    {
        return $this->returned[$line->id]['qty'] ?? 0;
    }

    /** `take` units of the line after those already back: regular units first, the odd one with the line's last unit. */
    private function part(int $index, GoodsReceiptLine $line, int $take): ReturnPart
    {
        $cost = $line->netCost();
        $regularLeft = max(0, $cost->regularUnits($line->quantity) - $this->qtyBack($line));
        $odd = $take > $regularLeft;
        $value = BigDecimal::of($cost->unit)->multipliedBy($odd ? $take - 1 : $take)
            ->plus($odd ? (string) $cost->odd : '0')->toScale(4);

        return new ReturnPart($index, $line->id, $line->variant_id, $take, $cost->unit, $odd ? $cost->odd : null, (string) $value);
    }
}
