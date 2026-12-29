<?php

declare(strict_types=1);

namespace App\Modules\Cash\Models;

use App\Modules\Auth\Models\User;
use App\Modules\Cash\Enums\CashMovementType;
use App\Shared\Branching\BelongsToBranch;
use App\Shared\Database\Immutable;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Cash that went into (+) or out of (−) a shift's drawer (phase 3 spec §6.2). Written only by PostCashMovement, which
 * keeps the shift's `expected_cash` with it; kept exactly as written.
 *
 * @property string $id
 * @property string $shift_id
 * @property string $branch_id
 * @property CashMovementType $type
 * @property string $amount
 * @property string|null $reason
 * @property string|null $source_type
 * @property string|null $source_id
 * @property string|null $user_id
 * @property string|null $client_ref
 * @property CarbonImmutable $created_at
 * @property-read CashShift $shift
 * @property-read User|null $user
 */
final class CashMovement extends Model
{
    use BelongsToBranch;
    use HasUlids;
    use Immutable;

    public const UPDATED_AT = null;

    /** @return BelongsTo<CashShift, $this> */
    public function shift(): BelongsTo
    {
        return $this->belongsTo(CashShift::class, 'shift_id');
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
            'type' => CashMovementType::class,
            'amount' => 'decimal:2',
            'created_at' => 'immutable_datetime',
        ];
    }
}
