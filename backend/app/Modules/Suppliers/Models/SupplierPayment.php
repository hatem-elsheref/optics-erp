<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Models;

use App\Shared\Branching\BelongsToBranch;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Money paid to a supplier, recorded in a branch and counted shop-wide (spec §7.10). Its allocations to receipts are
 * kept by AllocatePayments. The table is here for receipt posting; recording and voiding come with Task 5.
 *
 * @property string $id
 * @property string $branch_id
 * @property string $number
 * @property string $supplier_id
 * @property string $amount
 * @property string $method
 * @property CarbonImmutable $paid_on
 * @property string $status
 * @property CarbonImmutable $created_at
 * @property-read Supplier $supplier
 */
final class SupplierPayment extends Model
{
    use BelongsToBranch;
    use HasUlids;

    public const UPDATED_AT = null;

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'paid_on' => 'immutable_date',
            'cheque_due_on' => 'immutable_date',
            'voided_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
        ];
    }
}
