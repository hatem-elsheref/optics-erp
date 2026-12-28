<?php

declare(strict_types=1);

namespace App\Modules\Stock\Requests;

use App\Modules\Catalog\Enums\ProductKind;
use App\Modules\Stock\Data\StockFilters;
use App\Modules\Stock\Enums\StockStatus;
use App\Modules\Stock\Models\StockLevel;
use App\Shared\Database\Sort;
use App\Shared\Http\PageList;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class ListStockRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewAny', StockLevel::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'q' => ['nullable', 'string', 'max:100'],
            'kind' => ['nullable', Rule::in(array_column(ProductKind::cases(), 'value'))],
            'brand_id' => ['nullable', 'string'],
            'status' => ['nullable', Rule::in(array_column(StockStatus::cases(), 'value'))],
            'sort' => ['nullable', Rule::in(Sort::options('name', 'quantity'))],
            ...PageList::rules(),
        ];
    }

    public function filters(): StockFilters
    {
        $kind = $this->validated('kind');
        $status = $this->validated('status');

        return new StockFilters(
            search: $this->validated('q'),
            kind: $kind === null ? null : ProductKind::from($kind),
            brandId: $this->validated('brand_id'),
            status: $status === null ? null : StockStatus::from($status),
            sort: Sort::parse($this->validated('sort') ?? 'name'),
        );
    }
}
