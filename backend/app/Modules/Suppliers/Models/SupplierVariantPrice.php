<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Models;

use App\Modules\Catalog\Models\ProductVariant;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * The last price paid to a supplier for a variant, upserted (query builder, key `supplier_id, variant_id`) when a
 * receipt is posted. Read-only here: the composite key is not one Eloquent can save by.
 *
 * @property string $supplier_id
 * @property string $variant_id
 * @property string $last_unit_cost
 * @property CarbonImmutable $last_received_on
 * @property CarbonImmutable $updated_at
 * @property-read Supplier $supplier
 * @property-read ProductVariant $variant
 */
final class SupplierVariantPrice extends Model
{
    public const CREATED_AT = null;

    public $incrementing = false;

    protected $table = 'supplier_variant_prices';

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    /** @return BelongsTo<ProductVariant, $this> */
    public function variant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class, 'variant_id');
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'last_unit_cost' => 'decimal:4',
            'last_received_on' => 'immutable_date',
            'updated_at' => 'immutable_datetime',
        ];
    }
}
