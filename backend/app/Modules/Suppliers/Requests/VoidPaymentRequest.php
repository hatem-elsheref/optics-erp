<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Requests;

use App\Modules\Suppliers\Models\SupplierPayment;
use Illuminate\Foundation\Http\FormRequest;

final class VoidPaymentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('create', SupplierPayment::class);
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
