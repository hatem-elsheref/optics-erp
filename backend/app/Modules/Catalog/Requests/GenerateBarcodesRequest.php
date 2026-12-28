<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Requests;

use App\Modules\Catalog\Models\Product;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class GenerateBarcodesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('create', Product::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return ['product_id' => ['nullable', 'string', Rule::exists(Product::class, 'id')]];
    }
}
