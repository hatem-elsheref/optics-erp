<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * How much of a payment went to a receipt (spec §16.3). Read-only here: AllocatePayments and Support\Allocations write
 * the table under the supplier lock.
 *
 * @property string $id
 * @property string $payment_id
 * @property string $goods_receipt_id
 * @property string $amount
 * @property CarbonImmutable $created_at
 * @property-read GoodsReceipt $receipt
 */
final class SupplierPaymentAllocation extends Model
{
    use HasUlids;

    public const UPDATED_AT = null;

    /** @return BelongsTo<GoodsReceipt, $this> */
    public function receipt(): BelongsTo
    {
        return $this->belongsTo(GoodsReceipt::class, 'goods_receipt_id');
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['amount' => 'decimal:2', 'created_at' => 'immutable_datetime'];
    }
}
