<?php

declare(strict_types=1);

namespace App\Modules\Audit\Requests;

use App\Modules\Audit\Data\AuditFilters;
use App\Modules\Audit\Models\AuditEvent;
use App\Shared\Http\ApiError;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;

final class ListAuditEventsRequest extends FormRequest
{
    /** A whole day, or a moment with its offset. */
    private const MOMENT = 'date_format:Y-m-d,Y-m-d\TH:i:sP';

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
            'from' => ['nullable', self::MOMENT],
            'to' => ['nullable', self::MOMENT],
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

    /** In UTC, as the trail is stored. */
    private function moment(string $key, bool $endOfDay): ?CarbonImmutable
    {
        $value = $this->validated($key);

        if ($value === null) {
            return null;
        }

        $moment = CarbonImmutable::parse($value, 'UTC')->utc();

        return $endOfDay && strlen($value) === 10 ? $moment->endOfDay() : $moment;
    }
}
