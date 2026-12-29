<?php

declare(strict_types=1);

namespace App\Modules\Cash\Requests;

use App\Modules\Cash\Data\CashOutData;
use App\Modules\Cash\Enums\CashMovementType;
use App\Modules\Cash\Models\CashShift;
use App\Shared\Documents\ClientRef;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * `POST /api/cash/movements` (`cash.operate`; RecordCashOut checks the holder): `type` expense | handover, `amount`
 * above zero with at most 2 places (taken out: stored negative), `reason`; optional `client_ref`.
 */
final class CashOutRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('operate', CashShift::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'type' => ['required', Rule::in(array_column(CashMovementType::cashOuts(), 'value'))],
            'amount' => ['required', 'numeric', 'decimal:0,2', 'min:0.01', 'max:999999999999.99'],
            'reason' => ['required', 'string', 'max:500'],
            'client_ref' => ['nullable', 'string', 'ulid'],
        ];
    }

    public function cashOutData(): CashOutData
    {
        return new CashOutData(
            type: CashMovementType::from($this->validated('type')),
            amount: (string) $this->validated('amount'),
            reason: trim($this->validated('reason')),
            clientRef: ClientRef::from($this->validated('client_ref')),
        );
    }
}
