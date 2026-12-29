<?php

declare(strict_types=1);

namespace App\Modules\Sales\Models;

use App\Modules\Auth\Models\User;
use App\Modules\Cash\Models\CashShift;
use App\Modules\Customers\Models\Customer;
use App\Modules\Sales\Enums\InvoiceStatus;
use App\Shared\Branching\BelongsToBranch;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use LogicException;

/**
 * A sale in a branch (phase 3 spec §6.3), written once when posted; there are no drafts. Prices include VAT. After
 * posting only `paid` (payment allocations), `returned` (returns) and `status` change, under the customer's or the
 * invoice's lock; nothing else ever does and none is ever removed.
 *
 * @property string $id
 * @property string $branch_id
 * @property string $number
 * @property string|null $customer_id null: a walk-in
 * @property string $shift_id
 * @property CarbonImmutable $sold_on
 * @property string $sold_by
 * @property string $subtotal Σ line gross
 * @property string $discount
 * @property string $vat Σ line VAT
 * @property string $total subtotal − discount
 * @property string $paid
 * @property string $returned
 * @property InvoiceStatus $status
 * @property string|null $note
 * @property string|null $client_ref
 * @property CarbonImmutable $created_at
 * @property CarbonImmutable $updated_at
 * @property-read Customer|null $customer
 * @property-read CashShift $shift
 * @property-read User $seller
 * @property-read Collection<int, SalesInvoiceLine> $lines
 */
final class SalesInvoice extends Model
{
    use BelongsToBranch;
    use HasUlids;

    /** What payments and returns maintain after posting. */
    private const MAINTAINED = ['paid', 'returned', 'status', 'updated_at'];

    protected $fillable = [
        'number', 'customer_id', 'shift_id', 'sold_on', 'sold_by', 'subtotal', 'discount', 'vat', 'total', 'status', 'note',
        'client_ref', 'paid', 'returned',
    ];

    /** @var array<string, mixed> */
    protected $attributes = ['paid' => '0.00', 'returned' => '0.00'];

    /** @return BelongsTo<Customer, $this> */
    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    /** @return BelongsTo<CashShift, $this> */
    public function shift(): BelongsTo
    {
        return $this->belongsTo(CashShift::class, 'shift_id');
    }

    /** @return BelongsTo<User, $this> */
    public function seller(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sold_by');
    }

    /** @return HasMany<SalesInvoiceLine, $this> */
    public function lines(): HasMany
    {
        return $this->hasMany(SalesInvoiceLine::class)->orderBy('id');
    }

    protected static function booted(): void
    {
        self::updating(static function (self $invoice): void {
            if (array_diff(array_keys($invoice->getDirty()), self::MAINTAINED) !== []) {
                throw new LogicException('immutable');
            }
        });
        self::deleting(static fn () => throw new LogicException('immutable'));
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'status' => InvoiceStatus::class,
            'sold_on' => 'immutable_date',
            'subtotal' => 'decimal:2',
            'discount' => 'decimal:2',
            'vat' => 'decimal:2',
            'total' => 'decimal:2',
            'paid' => 'decimal:2',
            'returned' => 'decimal:2',
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
        ];
    }
}
