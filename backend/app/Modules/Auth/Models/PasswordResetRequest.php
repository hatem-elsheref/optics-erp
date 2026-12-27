<?php

declare(strict_types=1);

namespace App\Modules\Auth\Models;

use App\Modules\Auth\Enums\PasswordRequestStatus;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Someone who forgot their password asking the shop's managers for a new one. At most one pending per person
 * (a unique index on the generated `pending_user_id`).
 *
 * @property string $id
 * @property string $user_id
 * @property PasswordRequestStatus $status
 * @property string|null $requested_ip
 * @property string|null $user_agent
 * @property CarbonImmutable|null $created_at
 * @property CarbonImmutable|null $resolved_at
 * @property string|null $resolved_by
 * @property-read User $user
 */
final class PasswordResetRequest extends Model
{
    use HasUlids;

    public const UPDATED_AT = null;

    protected $fillable = ['user_id', 'status', 'requested_ip', 'user_agent', 'resolved_at', 'resolved_by'];

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'status' => PasswordRequestStatus::class,
            'created_at' => 'immutable_datetime',
            'resolved_at' => 'immutable_datetime',
        ];
    }
}
