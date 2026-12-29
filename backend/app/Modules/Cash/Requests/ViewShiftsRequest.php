<?php

declare(strict_types=1);

namespace App\Modules\Cash\Requests;

use App\Modules\Cash\Enums\ShiftStatus;
use App\Modules\Cash\Models\CashShift;
use App\Shared\Http\PageList;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** `GET /api/cash/shifts`, `/current` and `/{shift}`: `cash.operate` or `cash.view_all`; the list takes `status` and paging. */
final class ViewShiftsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewAny', CashShift::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            ...PageList::rules(),
            'status' => ['nullable', Rule::in(array_column(ShiftStatus::cases(), 'value'))],
        ];
    }

    public function status(): ?ShiftStatus
    {
        $status = $this->validated('status');

        return $status === null ? null : ShiftStatus::from($status);
    }

    public function perPage(): int
    {
        return (int) $this->validated('per_page', PageList::DEFAULT_SIZE);
    }
}
