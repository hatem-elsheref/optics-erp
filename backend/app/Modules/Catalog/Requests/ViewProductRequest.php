<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Requests;

use Illuminate\Foundation\Http\FormRequest;

final class ViewProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('view', $this->route('product'));
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [];
    }
}
