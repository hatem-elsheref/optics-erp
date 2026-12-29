<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Requests;

use App\Modules\Catalog\Enums\ProductKind;
use App\Modules\Catalog\Models\Product;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class ListBrandsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewAny', Product::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'q' => ['nullable', 'string', 'max:255'],
            'kind' => ['nullable', Rule::in(array_column(ProductKind::cases(), 'value'))],
        ];
    }

    public function kind(): ?ProductKind
    {
        $kind = $this->validated('kind');

        return is_string($kind) ? ProductKind::from($kind) : null;
    }
}
