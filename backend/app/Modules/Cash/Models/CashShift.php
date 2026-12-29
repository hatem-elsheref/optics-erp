<?php

declare(strict_types=1);

namespace App\Modules\Cash\Models;

use App\Modules\Auth\Models\User;
use App\Modules\Cash\Enums\ShiftStatus;
use App\Shared\Branching\BelongsToBranch;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use LogicException;

/**
 * A branch's cash drawer from its opening to its count (phase 3 spec §6.1, owner answer §16.1): one open shift per
 * branch (the unique generated `open_branch`), held by the cashier who opened it. Written by OpenShift, CloseShift and,
 * for `expected_cash` only, PostCashMovement; a closed shift never changes and none is ever removed.
 *
 * @property string $id
 * @property string $branch_id
 * @property string $number
 * @property ShiftStatus $status
 * @property string $holder_id
 * @property string $opened_by
 * @property CarbonImmutable $opened_at
 * @property string $opening_float
 * @property string $expected_cash
 * @property string|null $closed_by
 * @property CarbonImmutable|null $closed_at
 * @property string|null $counted_cash
 * @property string|null $difference
 * @property string|null $close_note
 * @property string|null $client_ref
 * @property-read User $holder
 * @property-read User|null $closer
 * @property-read Collection<int, CashMovement> $movements
 */
final class CashShift extends Model
{
    use BelongsToBranch;
    use HasUlids;

    public $timestamps = false;

    /** What the close writes; while open, nothing else but `expected_cash` (PostCashMovement) ever changes. */
    private const CLOSE_FIELDS = ['status', 'closed_by', 'closed_at', 'counted_cash', 'difference', 'close_note', 'expected_cash'];

    /** Set by OpenShiftLock and cleared when that transaction ends: the row is locked for this instance's writer. */
    private bool $lockedForCash = false;

    public function markLockedForCash(): void
    {
        $this->lockedForCash = true;
        $release = function (): void {
            $this->lockedForCash = false;
        };
        $this->getConnection()->afterCommit($release);
        $this->getConnection()->afterRollBack($release);
    }

    public function isLockedForCash(): bool
    {
        return $this->lockedForCash;
    }

    public function isOpen(): bool
    {
        return $this->status === ShiftStatus::Open;
    }

    /** @return BelongsTo<User, $this> */
    public function holder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'holder_id');
    }

    /** @return BelongsTo<User, $this> */
    public function closer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'closed_by');
    }

    /** @return HasMany<CashMovement, $this> */
    public function movements(): HasMany
    {
        return $this->hasMany(CashMovement::class, 'shift_id');
    }

    protected static function booted(): void
    {
        self::updating(static function (self $shift): void {
            $wasOpen = $shift->getOriginal('status') === ShiftStatus::Open;

            if (! $wasOpen || array_diff(array_keys($shift->getDirty()), self::CLOSE_FIELDS) !== []) {
                throw new LogicException('immutable');
            }
        });
        self::deleting(static fn () => throw new LogicException('immutable'));
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'status' => ShiftStatus::class,
            'opened_at' => 'immutable_datetime',
            'closed_at' => 'immutable_datetime',
            'opening_float' => 'decimal:2',
            'expected_cash' => 'decimal:2',
            'counted_cash' => 'decimal:2',
            'difference' => 'decimal:2',
        ];
    }
}
