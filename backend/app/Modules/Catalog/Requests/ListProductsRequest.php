<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Requests;

use App\Modules\Catalog\Data\ProductFilters;
use App\Modules\Catalog\Enums\ProductKind;
use App\Modules\Catalog\Models\Product;
use App\Shared\Http\PageList;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** The product list and its search. `archived` takes 1/0 or true/false. */
final class ListProductsRequest extends FormRequest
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
            'brand_id' => ['nullable', 'string', 'max:26'],
            'stock' => ['nullable', Rule::in(['in', 'low', 'out'])],
            'archived' => ['nullable', Rule::in(['1', '0', 'true', 'false'])],
            ...PageList::rules(),
        ];
    }

    public function filters(): ProductFilters
    {
        $kind = $this->validated('kind');

        return new ProductFilters(
            search: $this->validated('q'),
            kind: $kind === null ? null : ProductKind::from($kind),
            brandId: $this->validated('brand_id'),
            stock: $this->validated('stock'),
            archived: in_array($this->validated('archived'), ['1', 'true'], true),
        );
    }
}
