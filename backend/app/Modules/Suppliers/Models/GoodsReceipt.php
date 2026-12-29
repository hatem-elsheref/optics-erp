<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Models;

use App\Modules\Auth\Models\User;
use App\Modules\Suppliers\Enums\PaymentStatus;
use App\Modules\Suppliers\Enums\ReceiptStatus;
use App\Shared\Branching\BelongsToBranch;
use Brick\Math\BigDecimal;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use LogicException;

/**
 * Goods received from a supplier into a branch (spec §7.8). Written only by the receipt Actions: a draft is saved,
 * replaced and deleted freely; posting and voiding change only the status, number and their own fields. Only a draft
 * can be deleted. `paid` is the sum of its payment allocations, `returned` of its linked supplier returns' totals:
 * what is left to pay is total − paid − returned.
 *
 * @property string $id
 * @property string $branch_id
 * @property string $supplier_id
 * @property string|null $number
 * @property string|null $supplier_invoice_no
 * @property CarbonImmutable|null $supplier_invoice_date
 * @property CarbonImmutable $received_on
 * @property ReceiptStatus $status
 * @property string $subtotal
 * @property string $discount
 * @property string $tax
 * @property string $total
 * @property string $paid
 * @property string $returned
 * @property string|null $note
 * @property string $user_id
 * @property string|null $posted_by
 * @property CarbonImmutable|null $posted_at
 * @property string|null $voided_by
 * @property CarbonImmutable|null $voided_at
 * @property string|null $void_reason
 * @property CarbonImmutable $created_at
 * @property CarbonImmutable $updated_at
 * @property-read Supplier $supplier
 * @property-read User $user
 * @property-read User|null $poster
 * @property-read User|null $voider
 * @property-read Collection<int, GoodsReceiptLine> $lines
 */
final class GoodsReceipt extends Model
{
    use BelongsToBranch;
    use HasUlids;

    protected $fillable = [
        'supplier_id', 'supplier_invoice_no', 'supplier_invoice_date', 'received_on', 'status', 'subtotal', 'discount',
        'tax', 'total', 'note', 'user_id',
    ];

    /** @var array<string, mixed> */
    protected $attributes = ['paid' => '0.00', 'returned' => '0.00'];

    /** Null unless posted. */
    public function paymentStatus(): ?PaymentStatus
    {
        return $this->status === ReceiptStatus::Posted ? PaymentStatus::of($this->total, $this->paid, $this->returned) : null;
    }

    /** What is still owed on it; null unless posted. */
    public function left(): ?string
    {
        return $this->status === ReceiptStatus::Posted
            ? (string) BigDecimal::of($this->total)->minus($this->paid)->minus($this->returned)
            : null;
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return BelongsTo<User, $this> */
    public function poster(): BelongsTo
    {
        return $this->belongsTo(User::class, 'posted_by');
    }

    /** @return BelongsTo<User, $this> */
    public function voider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'voided_by');
    }

    /** @return HasMany<GoodsReceiptLine, $this> */
    public function lines(): HasMany
    {
        return $this->hasMany(GoodsReceiptLine::class)->orderBy('id');
    }

    protected static function booted(): void
    {
        self::deleting(static function (self $receipt): void {
            if ($receipt->getOriginal('status') !== ReceiptStatus::Draft) {
                throw new LogicException('Only a draft receipt can be deleted.');
            }
        });
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'status' => ReceiptStatus::class,
            'supplier_invoice_date' => 'immutable_date',
            'received_on' => 'immutable_date',
            'subtotal' => 'decimal:2',
            'discount' => 'decimal:2',
            'tax' => 'decimal:2',
            'total' => 'decimal:2',
            'paid' => 'decimal:2',
            'returned' => 'decimal:2',
            'posted_at' => 'immutable_datetime',
            'voided_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
        ];
    }
}
