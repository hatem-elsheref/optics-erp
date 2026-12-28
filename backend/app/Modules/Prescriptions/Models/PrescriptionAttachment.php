<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Models;

use App\Modules\Auth\Models\User;
use App\Modules\Customers\Models\Customer;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A prescription photo or a customer document (ID, insurance card), kept on the tenant's private disk and opened only
 * through a short-lived signed URL. Lives outside the immutable prescription: added before saving it (`pending`),
 * later to it, or to the customer alone. Removal is soft; the file goes 30 days later.
 *
 * @property string $id
 * @property string $customer_id
 * @property string|null $prescription_id
 * @property string $path never shown, nor audited
 * @property string $original_name
 * @property string $mime
 * @property int $size bytes as stored
 * @property bool $pending
 * @property string $uploaded_by
 * @property CarbonImmutable|null $removed_at
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 * @property-read Customer $customer
 * @property-read Prescription|null $prescription
 * @property-read User $uploader
 */
final class PrescriptionAttachment extends Model
{
    use HasUlids;

    /** Standing attachments a prescription may have. */
    public const MAX_PER_PRESCRIPTION = 5;

    /** The disk: per tenant (stancl's filesystem bootstrapper), never under public/. */
    public const DISK = 'local';

    /** @return BelongsTo<Customer, $this> */
    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    /** @return BelongsTo<Prescription, $this> */
    public function prescription(): BelongsTo
    {
        return $this->belongsTo(Prescription::class);
    }

    /** @return BelongsTo<User, $this> */
    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }

    /**
     * Not removed.
     *
     * @param  Builder<self>  $query
     */
    public function scopeStanding(Builder $query): void
    {
        $query->whereNull($query->qualifyColumn('removed_at'));
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'size' => 'integer',
            'pending' => 'boolean',
            'removed_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
        ];
    }
}
