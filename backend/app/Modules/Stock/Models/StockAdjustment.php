<?php

declare(strict_types=1);

namespace App\Modules\Stock\Models;

use App\Modules\Auth\Models\User;
use App\Modules\Stock\Enums\AdjustmentReason;
use App\Shared\Branching\BelongsToBranch;
use App\Shared\Database\Immutable;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A change to a branch's stock made by hand, with its reason. Written by RecordAdjustment; never changed or removed.
 *
 * @property string $id
 * @property string $branch_id
 * @property string $number
 * @property AdjustmentReason $reason
 * @property CarbonImmutable $adjusted_on
 * @property string|null $note
 * @property string $user_id
 * @property CarbonImmutable $created_at
 * @property-read User $user
 * @property-read Collection<int, StockAdjustmentLine> $lines
 */
final class StockAdjustment extends Model
{
    use BelongsToBranch;
    use HasUlids;
    use Immutable;

    public const UPDATED_AT = null;

    protected $fillable = ['branch_id', 'number', 'reason', 'adjusted_on', 'note', 'user_id'];

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return HasMany<StockAdjustmentLine, $this> */
    public function lines(): HasMany
    {
        return $this->hasMany(StockAdjustmentLine::class, 'adjustment_id')->orderBy('id');
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'reason' => AdjustmentReason::class,
            'adjusted_on' => 'immutable_date',
            'created_at' => 'immutable_datetime',
        ];
    }
}
