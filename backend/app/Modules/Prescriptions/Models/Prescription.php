<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Models;

use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Enums\Purpose;
use App\Modules\Prescriptions\Enums\Source;
use App\Shared\Database\Immutable;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * One exam or outside prescription of a customer, kept exactly as recorded: a mistake is fixed by a new prescription
 * that `corrects` this one. Seen in every branch (deliberately not BelongsToBranch); `branch_id` says where it was
 * recorded.
 *
 * @property string $id
 * @property string $number
 * @property string $customer_id
 * @property string $branch_id
 * @property string $recorded_by
 * @property Source $source
 * @property string|null $examiner_id
 * @property string|null $doctor_name
 * @property string|null $clinic_name
 * @property CarbonImmutable|null $issued_on
 * @property CarbonImmutable $examined_on
 * @property list<string> $purpose values of Purpose, in its order
 * @property int $recall_months
 * @property string|null $pd_binocular
 * @property string|null $notes
 * @property string|null $corrects_id
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 * @property-read Customer $customer
 * @property-read Branch $branch
 * @property-read User $recorder
 * @property-read User|null $examiner
 * @property-read Prescription|null $corrects
 * @property-read Prescription|null $correction
 * @property-read Collection<int, PrescriptionLine> $lines
 * @property-read Collection<int, PrescriptionAttachment> $attachments
 * @property-read int|null $attachments_count standing ones, when counted
 */
final class Prescription extends Model
{
    use HasUlids;
    use Immutable;

    /** Months until the next exam when none is given. */
    public const DEFAULT_RECALL_MONTHS = 12;

    protected $fillable = [
        'customer_id', 'source', 'examiner_id', 'doctor_name', 'clinic_name', 'issued_on', 'examined_on', 'purpose',
        'recall_months', 'pd_binocular', 'notes', 'corrects_id',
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
    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }

    /** @return BelongsTo<User, $this> */
    public function examiner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'examiner_id');
    }

    /**
     * The prescription this one corrects.
     *
     * @return BelongsTo<Prescription, $this>
     */
    public function corrects(): BelongsTo
    {
        return $this->belongsTo(self::class, 'corrects_id');
    }

    /**
     * The prescription that corrects this one, if any.
     *
     * @return HasOne<Prescription, $this>
     */
    public function correction(): HasOne
    {
        return $this->hasOne(self::class, 'corrects_id');
    }

    /**
     * Glasses first, then contact lenses; right eye before left.
     *
     * @return HasMany<PrescriptionLine, $this>
     */
    public function lines(): HasMany
    {
        return $this->hasMany(PrescriptionLine::class)
            ->orderByRaw("case kind when 'spectacle' then 0 else 1 end")
            ->orderByRaw("case eye when 'od' then 0 else 1 end");
    }

    /**
     * Its photos and scans, removed ones included: filter with `standing()`.
     *
     * @return HasMany<PrescriptionAttachment, $this>
     */
    public function attachments(): HasMany
    {
        return $this->hasMany(PrescriptionAttachment::class);
    }

    /**
     * Those no other prescription corrects: the ones that still stand.
     *
     * @param  Builder<self>  $query
     */
    public function scopeStanding(Builder $query): void
    {
        $query->whereNotExists(fn ($corrections) => $corrections->selectRaw('1')
            ->from('prescriptions as corrections')
            ->whereColumn('corrections.corrects_id', $query->qualifyColumn('id')));
    }

    /** @return list<Purpose> */
    public function purposes(): array
    {
        return array_map(Purpose::from(...), $this->purpose);
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'source' => Source::class,
            'issued_on' => 'immutable_date',
            'examined_on' => 'immutable_date',
            'purpose' => 'array',
            'recall_months' => 'integer',
            'pd_binocular' => 'decimal:1',
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
        ];
    }
}
