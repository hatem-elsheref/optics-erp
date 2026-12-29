<?php

declare(strict_types=1);

namespace App\Modules\Stock\Requests;

use App\Modules\Stock\Models\StockTransfer;
use Illuminate\Foundation\Http\FormRequest;

/** Receiving (at the destination) or cancelling (at the source) a transfer: `stock.transfer`. */
final class TransferStepRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('create', StockTransfer::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [];
    }
}
