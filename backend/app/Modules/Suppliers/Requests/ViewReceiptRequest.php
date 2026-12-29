<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Requests;

use App\Modules\Suppliers\Models\GoodsReceipt;
use Illuminate\Foundation\Http\FormRequest;

final class ViewReceiptRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewAny', GoodsReceipt::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [];
    }
}
