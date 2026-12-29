<?php

declare(strict_types=1);

namespace App\Modules\Stock\Models;

use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Stock\Enums\TransferStatus;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Goods on their way from one branch to another (spec §17.3). It belongs to two branches, so it has no `branch_id`
 * and no branch scope: every read says which side it stands on (`from_branch_id` or `to_branch_id`). Written by
 * SendTransfer; afterwards only ReceiveTransfer or CancelTransfer change it, once, under its row lock.
 *
 * @property string $id
 * @property string $number
 * @property string $from_branch_id
 * @property string $to_branch_id
 * @property TransferStatus $status
 * @property string|null $note
 * @property string $sent_by
 * @property CarbonImmutable $sent_at
 * @property string|null $received_by
 * @property CarbonImmutable|null $received_at
 * @property string|null $cancelled_by
 * @property CarbonImmutable|null $cancelled_at
 * @property CarbonImmutable $created_at
 * @property-read Branch $fromBranch
 * @property-read Branch $toBranch
 * @property-read User $sender
 * @property-read User|null $receiver
 * @property-read User|null $canceller
 * @property-read Collection<int, StockTransferLine> $lines
 */
final class StockTransfer extends Model
{
    use HasUlids;

    public const UPDATED_AT = null;

    protected $fillable = ['number', 'from_branch_id', 'to_branch_id', 'status', 'note', 'sent_by', 'sent_at'];

    /**
     * Transfers this branch sends or receives.
     *
     * @param  Builder<self>  $query
     * @return Builder<self>
     */
    public function scopeTouching(Builder $query, string $branchId): Builder
    {
        return $query->where(fn (Builder $q) => $q->where('from_branch_id', $branchId)->orWhere('to_branch_id', $branchId));
    }

    /** @return BelongsTo<Branch, $this> */
    public function fromBranch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'from_branch_id');
    }

    /** @return BelongsTo<Branch, $this> */
    public function toBranch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'to_branch_id');
    }

    /** @return BelongsTo<User, $this> */
    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sent_by');
    }

    /** @return BelongsTo<User, $this> */
    public function receiver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'received_by');
    }

    /** @return BelongsTo<User, $this> */
    public function canceller(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cancelled_by');
    }

    /** @return HasMany<StockTransferLine, $this> */
    public function lines(): HasMany
    {
        return $this->hasMany(StockTransferLine::class)->orderBy('id');
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'status' => TransferStatus::class,
            'sent_at' => 'immutable_datetime',
            'received_at' => 'immutable_datetime',
            'cancelled_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
        ];
    }
}
