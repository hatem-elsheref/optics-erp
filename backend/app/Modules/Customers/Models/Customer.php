<?php

declare(strict_types=1);

namespace App\Modules\Customers\Models;

use App\Modules\Branches\Models\Branch;
use App\Modules\Customers\Enums\Gender;
use App\Modules\Customers\Enums\Relationship;
use App\Modules\Prescriptions\Models\Prescription;
use App\Shared\Phone\Phone;
use App\Shared\Text\ArabicSearch;
use Carbon\CarbonImmutable;
use Database\Factories\Customers\CustomerFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use LogicException;

/**
 * A person the shop serves, known in every branch. Archived, never deleted.
 *
 * `name_search`, `mobile_search`, `mobile_verified` and `mobile_alt_search` follow `name`, `mobile` and `mobile_alt` on
 * every model save; a query-builder update bypasses that. `balance` and `opening_balance_set` are written only by
 * Sales\Actions\PostCustomerEntry and SetCustomerOpeningBalance under the row lock taken by lockForPosting().
 *
 * @property string $id
 * @property string $code
 * @property string|null $family_id
 * @property Relationship|null $relationship
 * @property string $name
 * @property string $name_search
 * @property string|null $mobile
 * @property bool $mobile_verified
 * @property string|null $mobile_search
 * @property string|null $mobile_alt
 * @property string|null $mobile_alt_search
 * @property Gender|null $gender
 * @property CarbonImmutable|null $birth_date
 * @property bool $birth_date_estimated
 * @property string|null $notes
 * @property CarbonImmutable|null $next_exam_due_on
 * @property string $balance what the customer owes the shop; negative, a credit they hold
 * @property bool $opening_balance_set
 * @property bool $whatsapp_opt_in
 * @property CarbonImmutable|null $whatsapp_opt_in_at
 * @property string $created_branch_id
 * @property string $created_by
 * @property CarbonImmutable|null $archived_at
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 * @property-read Family|null $family
 * @property-read Branch $createdBranch
 * @property-read Collection<int, Prescription> $prescriptions
 * @property-read Prescription|null $latestPrescription set by ShowCustomer (LatestPrescription), not a relation
 */
final class Customer extends Model
{
    /** @use HasFactory<CustomerFactory> */
    use HasFactory;

    use HasUlids;

    protected $fillable = [
        'code', 'family_id', 'relationship', 'name', 'mobile', 'mobile_alt', 'gender', 'birth_date', 'birth_date_estimated',
        'notes', 'next_exam_due_on', 'whatsapp_opt_in', 'whatsapp_opt_in_at', 'created_branch_id', 'created_by', 'archived_at',
    ];

    /** @var array<string, mixed> */
    protected $attributes = [
        'mobile_verified' => false, 'birth_date_estimated' => false, 'whatsapp_opt_in' => false,
        'balance' => '0.00', 'opening_balance_set' => false,
    ];

    /** Set by lockForPosting() and cleared when that transaction ends: the row is locked for this instance's writer. */
    private bool $lockedForPosting = false;

    /**
     * The customer read again with their row locked until the transaction ends, so their balance can change. Take it
     * after any document number and the shift, before invoices, products and stock (the lock order of backend CLAUDE.md).
     */
    public static function lockForPosting(string $id): self
    {
        $connection = (new self)->getConnection();

        if ($connection->transactionLevel() === 0) {
            throw new LogicException('Customer::lockForPosting must run inside a transaction.');
        }

        $customer = self::query()->lockForUpdate()->findOrFail($id);
        $customer->lockedForPosting = true;
        $release = static function () use ($customer): void {
            $customer->lockedForPosting = false;
        };
        $connection->afterCommit($release);
        $connection->afterRollBack($release);

        return $customer;
    }

    public function isLockedForPosting(): bool
    {
        return $this->lockedForPosting;
    }

    /** @return BelongsTo<Family, $this> */
    public function family(): BelongsTo
    {
        return $this->belongsTo(Family::class);
    }

    /** @return BelongsTo<Branch, $this> */
    public function createdBranch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'created_branch_id');
    }

    /**
     * Every prescription, corrected ones included.
     *
     * @return HasMany<Prescription, $this>
     */
    public function prescriptions(): HasMany
    {
        return $this->hasMany(Prescription::class);
    }

    /** @param Builder<self> $query */
    public function scopeActive(Builder $query): void
    {
        $query->whereNull('archived_at');
    }

    /** Whole years on today's date in Cairo. */
    public function age(): ?int
    {
        if ($this->birth_date === null) {
            return null;
        }

        $today = CarbonImmutable::now('Africa/Cairo');
        $beforeBirthday = $today->format('md') < $this->birth_date->format('md');

        return $today->year - $this->birth_date->year - ($beforeBirthday ? 1 : 0);
    }

    /** The number to reach them on: their own, else the family holder's. */
    public function contactPhone(): ?string
    {
        return $this->mobile ?? $this->family?->holder?->mobile;
    }

    protected static function booted(): void
    {
        self::saving(function (self $customer): void {
            if ($customer->isDirty('name')) {
                $customer->name_search = ArabicSearch::normalise($customer->name);
            }

            if ($customer->isDirty('mobile')) {
                $phone = self::phone($customer->mobile);
                $customer->mobile = $phone['value'];
                $customer->mobile_verified = $phone['verified'];
                $customer->mobile_search = $phone['search'];
            }

            if ($customer->isDirty('mobile_alt')) {
                $phone = self::phone($customer->mobile_alt);
                $customer->mobile_alt = $phone['value'];
                $customer->mobile_alt_search = $phone['search'];
            }
        });
    }

    /**
     * A number as stored: normalised, or null when blank. What is not a phone number is left as given (refusing it is
     * the request's job), unverified.
     *
     * @return array{value: string|null, verified: bool, search: string|null}
     */
    private static function phone(?string $raw): array
    {
        $raw = $raw === null || trim($raw) === '' ? null : trim($raw);
        $phone = $raw === null ? null : Phone::parse($raw);
        $value = $phone->value ?? $raw;

        return [
            'value' => $value,
            'verified' => $phone->verified ?? false,
            'search' => $value === null ? null : Phone::searchDigits($value),
        ];
    }

    protected static function newFactory(): CustomerFactory
    {
        return CustomerFactory::new();
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'relationship' => Relationship::class,
            'gender' => Gender::class,
            'mobile_verified' => 'boolean',
            'birth_date' => 'immutable_date',
            'birth_date_estimated' => 'boolean',
            'next_exam_due_on' => 'immutable_date',
            'balance' => 'decimal:2',
            'opening_balance_set' => 'boolean',
            // Only where SearchCustomers selects it.
            'last_exam_on' => 'immutable_date',
            'whatsapp_opt_in' => 'boolean',
            'whatsapp_opt_in_at' => 'immutable_datetime',
            'archived_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
        ];
    }
}
