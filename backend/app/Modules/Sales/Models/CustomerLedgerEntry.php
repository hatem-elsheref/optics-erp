<?php

declare(strict_types=1);

namespace App\Modules\Sales\Models;

use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Customers\Models\Customer;
use App\Modules\Sales\Enums\CustomerLedgerType;
use App\Shared\Database\Immutable;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One change to what a customer owes the shop. Written by PostCustomerEntry only; never changed or removed.
 *
 * Shop-wide on purpose: a customer belongs to the whole shop, so whoever may see customers sees every branch's entries
 * (no BelongsToBranch); `branch_id` is where the document was (null for an opening balance), shown beside each line.
 *
 * @property string $id
 * @property string $customer_id
 * @property CustomerLedgerType $type
 * @property string $amount signed: positive, the customer owes more
 * @property string $balance_after
 * @property string|null $branch_id
 * @property string $source_type
 * @property string $source_id
 * @property CarbonImmutable $occurred_on
 * @property string|null $user_id null: nobody was signed in
 * @property CarbonImmutable $created_at
 * @property-read Customer $customer
 * @property-read Branch|null $branch
 * @property-read User|null $user
 */
final class CustomerLedgerEntry extends Model
{
    use HasUlids;
    use Immutable;

    public const UPDATED_AT = null;

    protected $table = 'customer_ledger';

    protected $fillable = [
        'customer_id', 'type', 'amount', 'balance_after', 'branch_id', 'source_type', 'source_id', 'occurred_on', 'user_id',
    ];

    /** @return BelongsTo<Customer, $this> */
    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    /** @return BelongsTo<Branch, $this> */
    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'type' => CustomerLedgerType::class,
            'amount' => 'decimal:2',
            'balance_after' => 'decimal:2',
            'occurred_on' => 'immutable_date',
            'created_at' => 'immutable_datetime',
        ];
    }
}
