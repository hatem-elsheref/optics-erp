<?php

declare(strict_types=1);

namespace App\Modules\Platform\Models;

use App\Modules\Audit\Enums\Severity;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use LogicException;
use Stancl\Tenancy\Database\Concerns\CentralConnection;

/**
 * What the platform operator did to a shop. Kept as it happened: it can be neither changed nor removed through
 * the model.
 *
 * @property string $id
 * @property CarbonImmutable $occurred_at
 * @property string|null $actor_name
 * @property string|null $tenant_id
 * @property string $event
 * @property Severity $severity
 * @property array<string, mixed>|null $data
 */
final class PlatformAuditEvent extends Model
{
    use CentralConnection;
    use HasUlids;

    public $timestamps = false;

    protected $fillable = ['occurred_at', 'actor_name', 'tenant_id', 'event', 'severity', 'data'];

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
            'data' => 'array',
        ];
    }
}
