<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Models;

use App\Modules\Auth\Models\User;
use App\Modules\Suppliers\Enums\PaymentMethod;
use App\Modules\Suppliers\Enums\PaymentState;
use App\Shared\Branching\BelongsToBranch;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use LogicException;

/**
 * Money paid to a supplier, recorded in a branch and counted shop-wide (spec §7.10). Written by RecordPayment and,
 * for its void fields only, VoidPayment; never removed. Its allocations to receipts are kept by AllocatePayments.
 *
 * @property string $id
 * @property string $branch_id
 * @property string $number
 * @property string $supplier_id
 * @property string $amount
 * @property PaymentMethod $method
 * @property string|null $reference
 * @property string|null $cheque_no
 * @property CarbonImmutable|null $cheque_due_on
 * @property CarbonImmutable $paid_on
 * @property string|null $note
 * @property PaymentState $status
 * @property string|null $user_id
 * @property string|null $voided_by
 * @property CarbonImmutable|null $voided_at
 * @property string|null $void_reason
 * @property CarbonImmutable $created_at
 * @property-read Supplier $supplier
 * @property-read User|null $user
 * @property-read User|null $voider
 * @property-read Collection<int, SupplierPaymentAllocation> $allocations
 */
final class SupplierPayment extends Model
{
    use BelongsToBranch;
    use HasUlids;

    public const UPDATED_AT = null;

    /** What a void writes; nothing else ever changes. */
    private const VOID_FIELDS = ['status', 'voided_by', 'voided_at', 'void_reason'];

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
    public function voider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'voided_by');
    }

    /** @return HasMany<SupplierPaymentAllocation, $this> */
    public function allocations(): HasMany
    {
        return $this->hasMany(SupplierPaymentAllocation::class, 'payment_id');
    }

    protected static function booted(): void
    {
        self::updating(static function (self $payment): void {
            $voiding = $payment->getOriginal('status') === PaymentState::Posted && $payment->status === PaymentState::Void;

            if (! $voiding || array_diff(array_keys($payment->getDirty()), self::VOID_FIELDS) !== []) {
                throw new LogicException('immutable');
            }
        });
        self::deleting(static fn () => throw new LogicException('immutable'));
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'method' => PaymentMethod::class,
            'status' => PaymentState::class,
            'paid_on' => 'immutable_date',
            'cheque_due_on' => 'immutable_date',
            'voided_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
        ];
    }
}
