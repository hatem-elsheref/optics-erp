<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Models;

use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Suppliers\Support\NetCost;
use App\Shared\Database\Immutable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

/**
 * A line of a goods receipt. The model never changes or removes one: a draft's lines are replaced, and `net_unit_cost`
 * and `net_odd_unit_cost` set at posting, by the receipt Actions with query-builder writes, only on a draft locked in their transaction.
 *
 * @property string $id
 * @property string $goods_receipt_id
 * @property string $variant_id
 * @property int $quantity
 * @property string $unit_cost before tax and the header discount
 * @property string $line_total
 * @property string|null $net_unit_cost the cost it came in at, after the discount; set when posted
 * @property string|null $net_odd_unit_cost when set, one unit (the last) came in at this cost instead (SpreadDiscount)
 * @property-read ProductVariant $variant
 */
final class GoodsReceiptLine extends Model
{
    use HasUlids;
    use Immutable;

    public $timestamps = false;

    protected $fillable = ['variant_id', 'quantity', 'unit_cost', 'line_total'];

    /** @return BelongsTo<ProductVariant, $this> */
    public function variant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class);
    }

    /** What its units came in at: posted lines only. */
    public function netCost(): NetCost
    {
        if ($this->net_unit_cost === null) {
            throw new LogicException('A line has no cost until its receipt is posted.');
        }

        return new NetCost($this->net_unit_cost, $this->net_odd_unit_cost);
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'quantity' => 'integer',
            'unit_cost' => 'decimal:4',
            'line_total' => 'decimal:2',
            'net_unit_cost' => 'decimal:4',
            'net_odd_unit_cost' => 'decimal:4',
        ];
    }
}
