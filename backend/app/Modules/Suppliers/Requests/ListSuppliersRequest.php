<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Requests;

use App\Modules\Suppliers\Data\SupplierFilters;
use App\Modules\Suppliers\Models\Supplier;
use App\Shared\Database\Sort;
use App\Shared\Http\PageList;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** The list and its search. `archived` takes 1/0 or true/false. `-balance` lists who is owed most first. */
final class ListSuppliersRequest extends FormRequest
{
    private const BOOLEANS = ['1', '0', 'true', 'false'];

    public function authorize(): bool
    {
        return $this->user()->can('viewAny', Supplier::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'q' => ['nullable', 'string', 'max:255'],
            'archived' => ['nullable', Rule::in(self::BOOLEANS)],
            'sort' => ['nullable', Rule::in(Sort::options('name', 'balance', 'last_activity'))],
            ...PageList::rules(),
        ];
    }

    public function filters(): SupplierFilters
    {
        return new SupplierFilters(
            search: $this->validated('q'),
            archived: in_array($this->validated('archived'), ['1', 'true'], true),
            sort: $this->validated('sort') ?? 'name',
        );
    }
}
