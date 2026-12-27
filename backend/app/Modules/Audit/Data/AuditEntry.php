<?php

declare(strict_types=1);

namespace App\Modules\Audit\Data;

use App\Modules\Audit\Enums\Severity;
use Illuminate\Database\Eloquent\Model;

/** What happened, as the caller knows it. Who, where and when are added by RecordAudit. */
final readonly class AuditEntry
{
    /**
     * @param  array<string, mixed>  $data  what changed and any context; never put secrets in it
     * @param  list<string>  $branchIds  the branches of the person it is about (`user.*`, `auth.*`)
     */
    public function __construct(
        public string $event,
        public Severity $severity = Severity::Info,
        public ?Model $subject = null,
        public ?string $subjectLabel = null,
        public ?int $amountMinor = null,
        public array $data = [],
        public ?string $reason = null,
        public ?string $approvedBy = null,
        public array $branchIds = [],
    ) {}
}
