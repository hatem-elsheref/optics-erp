<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Requests;

use Illuminate\Foundation\Http\FormRequest;

final class ViewSupplierRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('view', $this->route('supplier'));
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [];
    }
}
