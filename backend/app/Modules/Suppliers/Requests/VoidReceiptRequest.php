<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Requests;

use App\Modules\Suppliers\Models\GoodsReceipt;
use Illuminate\Foundation\Http\FormRequest;

final class VoidReceiptRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('manage', GoodsReceipt::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return ['reason' => ['required', 'string', 'max:500']];
    }

    public function reason(): string
    {
        return trim($this->validated('reason'));
    }
}
