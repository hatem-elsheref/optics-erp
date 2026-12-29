<?php

declare(strict_types=1);

namespace App\Modules\Cash\Requests;

use App\Modules\Cash\Data\CloseShiftData;
use App\Modules\Cash\Models\CashShift;
use Illuminate\Foundation\Http\FormRequest;

/**
 * `POST /api/cash/shifts/{shift}/close` (`cash.operate` or `cash.view_all`; CloseShift checks the holder):
 * `counted_cash` 0 or more, at most 2 places; optional `close_note`.
 */
final class CloseShiftRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('close', CashShift::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'counted_cash' => ['required', 'numeric', 'decimal:0,2', 'min:0', 'max:999999999999.99'],
            'close_note' => ['nullable', 'string', 'max:500'],
        ];
    }

    public function closeData(): CloseShiftData
    {
        $note = $this->validated('close_note');

        return new CloseShiftData((string) $this->validated('counted_cash'), $note === null ? null : trim($note));
    }
}
