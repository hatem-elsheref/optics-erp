<?php

declare(strict_types=1);

namespace App\Modules\Audit\Resources;

use App\Modules\Audit\Models\AuditEvent;
use App\Shared\Http\CsvDownload;

/** The trail as CSV columns, headed in one language. Event keys, severities and `data` stay as recorded. */
final readonly class AuditCsv
{
    private const COLUMNS = [
        'occurred_at', 'actor', 'event', 'severity', 'branch', 'subject_type', 'subject', 'subject_id', 'amount_minor',
        'reason', 'data', 'ip', 'device',
    ];

    /** @param  array<array-key, string>  $branchNames  by id, of the branches the reader may name */
    public function __construct(private string $locale, private array $branchNames) {}

    /** @return list<string> */
    public function headers(): array
    {
        return array_map(
            fn (string $column): string => (string) trans('export.audit.'.$column, locale: $this->locale),
            self::COLUMNS,
        );
    }

    /** @return list<string|int|null> */
    public function row(AuditEvent $event): array
    {
        return [
            CsvDownload::time($event->occurred_at),
            $event->actor_name,
            $event->event,
            $event->severity->value,
            $this->branchNames[$event->branch_id ?? ''] ?? null,
            $event->subject_type,
            $event->subject_label,
            $event->subject_id,
            $event->amount_minor,
            $event->reason,
            $event->data ? json_encode($event->data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR) : null,
            $event->ip,
            $event->device,
        ];
    }
}
