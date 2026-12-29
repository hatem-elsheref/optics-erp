<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Models;

use App\Modules\Auth\Models\User;
use App\Shared\Branching\BelongsToBranch;
use App\Shared\Database\Immutable;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Goods sent back to a supplier from a branch (spec §7.9, §15.3). Written once by RecordSupplierReturn.
 *
 * @property string $id
 * @property string $branch_id
 * @property string $number
 * @property string $supplier_id
 * @property string|null $goods_receipt_id
 * @property CarbonImmutable $returned_on
 * @property string $reason
 * @property string $value what the goods were worth in stock, 4 places
 * @property string|null $tax entered on an unlinked return
 * @property string $total taken off the supplier's balance
 * @property string|null $user_id
 * @property CarbonImmutable $created_at
 * @property-read Supplier $supplier
 * @property-read GoodsReceipt|null $receipt
 * @property-read User|null $user
 * @property-read Collection<int, SupplierReturnLine> $lines
 */
final class SupplierReturn extends Model
{
    use BelongsToBranch;
    use HasUlids;
    use Immutable;

    public const UPDATED_AT = null;

    protected $fillable = ['number', 'supplier_id', 'goods_receipt_id', 'returned_on', 'reason', 'value', 'tax', 'total', 'user_id'];

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    /** @return BelongsTo<GoodsReceipt, $this> */
    public function receipt(): BelongsTo
    {
        return $this->belongsTo(GoodsReceipt::class, 'goods_receipt_id');
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return HasMany<SupplierReturnLine, $this> */
    public function lines(): HasMany
    {
        return $this->hasMany(SupplierReturnLine::class)->orderBy('id');
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'returned_on' => 'immutable_date',
            'value' => 'decimal:4',
            'tax' => 'decimal:2',
            'total' => 'decimal:2',
            'created_at' => 'immutable_datetime',
        ];
    }
}
