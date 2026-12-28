<?php

declare(strict_types=1);

namespace App\Modules\Stock\Models;

use App\Modules\Catalog\Models\ProductVariant;
use App\Shared\Database\Immutable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property string $id
 * @property string $adjustment_id
 * @property string $variant_id
 * @property int $quantity negative went out
 * @property string|null $unit_cost null on the way out
 * @property-read ProductVariant $variant
 */
final class StockAdjustmentLine extends Model
{
    use HasUlids;
    use Immutable;

    public $timestamps = false;

    protected $fillable = ['variant_id', 'quantity', 'unit_cost'];

    /** @return BelongsTo<ProductVariant, $this> */
    public function variant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class);
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['quantity' => 'integer', 'unit_cost' => 'decimal:4'];
    }
}
