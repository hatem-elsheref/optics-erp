<?php

declare(strict_types=1);

namespace App\Modules\Stock\Requests;

use App\Modules\Stock\Enums\TransferStatus;
use App\Modules\Stock\Models\StockTransfer;
use App\Shared\Http\PageList;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** The current branch's transfers: `direction` out (it sent) or in (sent to it), both when left out; `status`. */
final class ListTransfersRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewAny', StockTransfer::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'direction' => ['nullable', Rule::in(['out', 'in'])],
            'status' => ['nullable', Rule::in(array_column(TransferStatus::cases(), 'value'))],
            ...PageList::rules(),
        ];
    }

    public function direction(): ?string
    {
        return $this->validated('direction');
    }

    public function status(): ?TransferStatus
    {
        $status = $this->validated('status');

        return $status === null ? null : TransferStatus::from($status);
    }
}
