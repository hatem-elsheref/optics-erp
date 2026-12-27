<?php

declare(strict_types=1);

namespace App\Modules\Audit\Models;

use App\Modules\Audit\Enums\Severity;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use LogicException;

/**
 * One thing somebody did, kept as it happened: it can be neither changed nor removed through the model.
 * Deliberately not BelongsToBranch: the trail is tenant-wide, and readers filter by branch themselves.
 *
 * @property string $id
 * @property CarbonImmutable $occurred_at
 * @property string|null $actor_id
 * @property string|null $actor_name
 * @property string|null $branch_id null for tenant-wide actions
 * @property list<string>|null $branch_ids the branches of the person a `user.*` or `auth.*` event is about
 * @property string $event
 * @property Severity $severity
 * @property string|null $subject_type
 * @property string|null $subject_id
 * @property string|null $subject_label
 * @property int|null $amount_minor
 * @property array<string, mixed>|null $data
 * @property string|null $reason
 * @property string|null $approved_by
 * @property string|null $ip
 * @property string|null $device
 * @property string|null $request_id
 */
final class AuditEvent extends Model
{
    use HasUlids;

    public $timestamps = false;

    protected $fillable = [
        'occurred_at', 'actor_id', 'actor_name', 'branch_id', 'branch_ids', 'event', 'severity', 'subject_type', 'subject_id',
        'subject_label', 'amount_minor', 'data', 'reason', 'approved_by', 'ip', 'device', 'request_id',
    ];

    protected static function booted(): void
    {
        self::updating(static fn () => throw new LogicException('The audit trail cannot be changed.'));
        self::deleting(static fn () => throw new LogicException('The audit trail cannot be changed.'));
    }

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'occurred_at' => 'immutable_datetime',
            'severity' => Severity::class,
            'amount_minor' => 'integer',
            'data' => 'array',
            'branch_ids' => 'array',
        ];
    }
}
