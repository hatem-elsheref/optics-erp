<?php

declare(strict_types=1);

namespace App\Modules\Stock\Models;

use App\Modules\Auth\Models\User;
use App\Modules\Stock\Enums\MovementType;
use App\Shared\Branching\BelongsToBranch;
use App\Shared\Database\Immutable;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One change to a branch's stock, as it happened. Written by MoveStock; never changed or removed.
 *
 * @property string $id
 * @property string $branch_id
 * @property string $variant_id
 * @property MovementType $type
 * @property int $quantity negative goes out
 * @property string $unit_cost
 * @property int $quantity_after
 * @property string $avg_cost_after
 * @property string $source_type
 * @property string $source_id
 * @property string|null $note
 * @property string|null $user_id null: nobody was signed in
 * @property CarbonImmutable $occurred_at
 * @property CarbonImmutable $created_at
 * @property-read User|null $user
 */
final class StockMovement extends Model
{
    use BelongsToBranch;
    use HasUlids;
    use Immutable;

    public const UPDATED_AT = null;

    protected $fillable = [
        'branch_id', 'variant_id', 'type', 'quantity', 'unit_cost', 'quantity_after', 'avg_cost_after', 'source_type',
        'source_id', 'note', 'user_id', 'occurred_at',
    ];

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'type' => MovementType::class,
            'quantity' => 'integer',
            'unit_cost' => 'decimal:4',
            'quantity_after' => 'integer',
            'avg_cost_after' => 'decimal:4',
            'occurred_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
        ];
    }
}
