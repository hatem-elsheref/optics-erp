<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Requests;

use Illuminate\Foundation\Http\FormRequest;

/** Archive and restore: no input, the path says it all. */
final class ArchiveSupplierRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('supplier'));
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [];
    }
}
