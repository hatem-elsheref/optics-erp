<?php

declare(strict_types=1);

namespace App\Modules\Stock\Requests;

use App\Modules\Stock\Models\StockTransfer;
use Illuminate\Foundation\Http\FormRequest;

/** One transfer, seen from either of its branches. */
final class ViewTransferRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewAny', StockTransfer::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [];
    }
}
