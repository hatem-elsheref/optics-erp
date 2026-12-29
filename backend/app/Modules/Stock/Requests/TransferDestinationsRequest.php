<?php

declare(strict_types=1);

namespace App\Modules\Stock\Requests;

use App\Modules\Stock\Models\StockTransfer;
use Illuminate\Foundation\Http\FormRequest;

/** The branches the current one may send to: only someone who may send (`stock.transfer`) asks. */
final class TransferDestinationsRequest extends FormRequest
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
