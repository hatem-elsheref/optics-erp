<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Models;

use App\Shared\Phone\Phone;
use App\Shared\Text\ArabicSearch;
use Carbon\CarbonImmutable;
use Database\Factories\Suppliers\SupplierFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;
use LogicException;

/**
 * Someone the shop buys from, known in every branch. Archived, never deleted.
 *
 * `balance` is what the shop owes (negative: a credit with them): the sum of the ledger, written only by
 * PostSupplierEntry under the row lock taken by lockForPosting(). `name_search`, `mobile_search` and `mobile_verified`
 * follow `name` and `mobile` on every model save.
 *
 * @property string $id
 * @property string $code
 * @property string $name
 * @property string $name_search
 * @property string|null $mobile
 * @property bool $mobile_verified
 * @property string|null $mobile_search
 * @property string|null $phone_alt
 * @property string|null $address
 * @property string|null $tax_id
 * @property string|null $notes
 * @property string $balance
 * @property bool $opening_balance_set
 * @property CarbonImmutable|null $archived_at
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 * @property CarbonImmutable|null $last_activity_on only where ListSuppliers or ShowSupplier selects it
 */
final class Supplier extends Model
{
    /** @use HasFactory<SupplierFactory> */
    use HasFactory;

    use HasUlids;

    protected $fillable = ['code', 'name', 'mobile', 'phone_alt', 'address', 'tax_id', 'notes', 'archived_at'];

    /** @var array<string, mixed> */
    protected $attributes = ['balance' => '0.00', 'mobile_verified' => false, 'opening_balance_set' => false];

    /** Set by lockForPosting() and cleared when that transaction ends: the row is locked for this instance's writer. */
    private bool $lockedForPosting = false;

    /**
     * The supplier read again with its row locked until the transaction ends, so its balance can change. Take it before
     * any product or stock row (the lock order of backend CLAUDE.md), after any document number.
     */
    public static function lockForPosting(string $id): self
    {
        $connection = (new self)->getConnection();

        if ($connection->transactionLevel() === 0) {
            throw new LogicException('Supplier::lockForPosting must run inside a transaction.');
        }

        $supplier = self::query()->lockForUpdate()->findOrFail($id);
        $supplier->lockedForPosting = true;
        $release = static function () use ($supplier): void {
            $supplier->lockedForPosting = false;
        };
        $connection->afterCommit($release);
        $connection->afterRollBack($release);

        return $supplier;
    }

    public function isLockedForPosting(): bool
    {
        return $this->lockedForPosting;
    }

    /** @return HasMany<SupplierLedgerEntry, $this> */
    public function ledger(): HasMany
    {
        return $this->hasMany(SupplierLedgerEntry::class);
    }

    /** @param Builder<self> $query */
    public function scopeActive(Builder $query): void
    {
        $query->whereNull('archived_at');
    }

    /**
     * Adds `last_activity_on`: the date of the latest ledger entry, null without one (one index lookup per row).
     *
     * @param  Builder<self>  $query
     */
    public function scopeWithLastActivity(Builder $query): void
    {
        $query->selectSub(
            DB::table('supplier_ledger')->whereColumn('supplier_ledger.supplier_id', 'suppliers.id')->selectRaw('max(occurred_on)'),
            'last_activity_on',
        );
    }

    protected static function booted(): void
    {
        self::saving(function (self $supplier): void {
            if ($supplier->isDirty('name')) {
                $supplier->name_search = ArabicSearch::normalise($supplier->name);
            }

            if ($supplier->isDirty('mobile')) {
                $phone = self::phone($supplier->mobile);
                $supplier->mobile = $phone['value'];
                $supplier->mobile_verified = $phone['verified'];
                $supplier->mobile_search = $phone['value'] === null ? null : Phone::searchDigits($phone['value']);
            }

            if ($supplier->isDirty('phone_alt')) {
                $supplier->phone_alt = self::phone($supplier->phone_alt)['value'];
            }
        });
    }

    /**
     * A number as stored: normalised, or null when blank. What is not a phone number is left as given (refusing it is
     * the request's job), unverified.
     *
     * @return array{value: string|null, verified: bool}
     */
    private static function phone(?string $raw): array
    {
        $raw = $raw === null || trim($raw) === '' ? null : trim($raw);
        $phone = $raw === null ? null : Phone::parse($raw);

        return ['value' => $phone->value ?? $raw, 'verified' => $phone->verified ?? false];
    }

    protected static function newFactory(): SupplierFactory
    {
        return SupplierFactory::new();
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'mobile_verified' => 'boolean',
            'balance' => 'decimal:2',
            'opening_balance_set' => 'boolean',
            'last_activity_on' => 'immutable_date',
            'archived_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
        ];
    }
}
