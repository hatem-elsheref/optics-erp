<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Models;

use App\Modules\Catalog\Models\ProductVariant;
use App\Shared\Database\Immutable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A line of a supplier return. A linked return keeps one per receipt line it takes units from (a variant received on
 * two lines makes two), which is how what is left to return is counted.
 *
 * @property string $id
 * @property string $supplier_return_id
 * @property string|null $goods_receipt_line_id
 * @property string $variant_id
 * @property int $quantity
 * @property string $unit_cost
 * @property string|null $odd_unit_cost one of the units (the receipt line's odd unit) went at this cost
 * @property string $value exactly what left the stock
 * @property-read ProductVariant $variant
 */
final class SupplierReturnLine extends Model
{
    use HasUlids;
    use Immutable;

    public $timestamps = false;

    /** @return BelongsTo<ProductVariant, $this> */
    public function variant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class);
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'quantity' => 'integer',
            'unit_cost' => 'decimal:4',
            'odd_unit_cost' => 'decimal:4',
            'value' => 'decimal:4',
        ];
    }
}
