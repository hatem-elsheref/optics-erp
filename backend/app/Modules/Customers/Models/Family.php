<?php

declare(strict_types=1);

namespace App\Modules\Customers\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Two or more customers who belong together, one of them the holder. A customer on their own has none.
 *
 * @property string $id
 * @property string|null $holder_customer_id
 * @property string|null $name
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $updated_at
 * @property-read Customer|null $holder
 */
final class Family extends Model
{
    use HasUlids;

    protected $fillable = ['holder_customer_id', 'name'];

    /** @return BelongsTo<Customer, $this> */
    public function holder(): BelongsTo
    {
        return $this->belongsTo(Customer::class, 'holder_customer_id');
    }

    /** @return HasMany<Customer, $this> */
    public function members(): HasMany
    {
        return $this->hasMany(Customer::class);
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return ['created_at' => 'immutable_datetime', 'updated_at' => 'immutable_datetime'];
    }
}
