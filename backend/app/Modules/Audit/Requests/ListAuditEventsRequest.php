<?php

declare(strict_types=1);

namespace App\Modules\Audit\Requests;

use App\Modules\Audit\Data\AuditFilters;
use App\Modules\Audit\Models\AuditEvent;
use App\Shared\Http\ApiError;
use App\Shared\Http\PageList;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;

final class ListAuditEventsRequest extends FormRequest
{
    /** A whole day, or a moment with its offset or Z (`p`), with or without milliseconds (`v`). */
    private const MOMENT = 'date_format:Y-m-d,Y-m-d\TH:i:sP,Y-m-d\TH:i:sp,Y-m-d\TH:i:s.vP,Y-m-d\TH:i:s.vp';

    /** Whose days a bare date means. */
    private const TIMEZONE = 'Africa/Cairo';

    /** Keeps the move to UTC inside the years the database can compare with. */
    private const EARLIEST = 'after:2000-01-01';

    public function authorize(): bool
    {
        return $this->user()->can('viewAny', AuditEvent::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'branch_id' => ['nullable', 'ulid'],
            'actor_id' => ['nullable', 'ulid'],
            'event' => ['nullable', 'string', 'max:100'],
            'subject_type' => ['nullable', 'string', 'max:191'],
            'subject_id' => ['nullable', 'string', 'max:64'],
            'from' => ['nullable', self::MOMENT, self::EARLIEST],
            'to' => ['nullable', self::MOMENT, self::EARLIEST],
            ...PageList::rules(),
        ];
    }

    public function filters(): AuditFilters
    {
        return new AuditFilters(
            branchId: $this->validated('branch_id'),
            actorId: $this->validated('actor_id'),
            event: $this->validated('event'),
            subjectType: $this->validated('subject_type'),
            subjectId: $this->validated('subject_id'),
            from: $this->moment('from', endOfDay: false),
            to: $this->moment('to', endOfDay: true),
        );
    }

    /** Asking for a branch outside one's own is refused rather than answered with nothing. */
    protected function passedValidation(): void
    {
        $branchId = $this->validated('branch_id');
        $user = $this->user();

        if ($branchId !== null && ! $user->seesAllBranches() && ! $user->branches->contains('id', $branchId)) {
            ApiError::make('branch_id', 'branch_forbidden', status: 403);
        }
    }

    /** In UTC, as the trail is stored. A bare date is the whole of that day in TIMEZONE, both ends included. */
    private function moment(string $key, bool $endOfDay): ?CarbonImmutable
    {
        $value = $this->validated($key);

        if ($value === null) {
            return null;
        }

        if (strlen($value) !== 10) {
            return CarbonImmutable::parse($value)->utc();
        }

        $day = CarbonImmutable::parse($value, self::TIMEZONE);

        // The second before the next day starts: 23:59:59 happens twice on the night the clocks go back.
        return $endOfDay ? $day->addDay()->startOfDay()->utc()->subSecond() : $day->utc();
    }
}
