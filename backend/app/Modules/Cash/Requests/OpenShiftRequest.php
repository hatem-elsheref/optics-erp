<?php

declare(strict_types=1);

namespace App\Modules\Cash\Requests;

use App\Modules\Cash\Data\OpenShiftData;
use App\Modules\Cash\Models\CashShift;
use App\Shared\Documents\ClientRef;
use Illuminate\Foundation\Http\FormRequest;

/** `POST /api/cash/shifts` (`cash.operate`): `opening_float` 0 or more, at most 2 places; optional `client_ref`. */
final class OpenShiftRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('operate', CashShift::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'opening_float' => ['required', 'numeric', 'decimal:0,2', 'min:0', 'max:999999999999.99'],
            'client_ref' => ['nullable', 'string', 'ulid'],
        ];
    }

    public function shiftData(): OpenShiftData
    {
        return new OpenShiftData(
            openingFloat: (string) $this->validated('opening_float'),
            clientRef: ClientRef::from($this->validated('client_ref')),
        );
    }
}
