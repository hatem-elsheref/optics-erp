<?php

declare(strict_types=1);

namespace App\Modules\Customers\Requests;

use App\Modules\Customers\Data\CustomerFilters;
use App\Modules\Customers\Models\Customer;
use App\Shared\Database\Sort;
use App\Shared\Http\PageList;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** The list, its search and its export. Yes/no filters take 1/0 or true/false. */
final class ListCustomersRequest extends FormRequest
{
    private const BOOLEANS = ['1', '0', 'true', 'false'];

    public function authorize(): bool
    {
        return $this->user()->can('viewAny', Customer::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'q' => ['nullable', 'string', 'max:255'],
            'due' => ['nullable', Rule::in(['overdue', 'this_month'])],
            'has_family' => ['nullable', Rule::in(self::BOOLEANS)],
            'archived' => ['nullable', Rule::in(self::BOOLEANS)],
            'sort' => ['nullable', Rule::in(Sort::options('name', 'code', 'created_at', 'last_exam'))],
            ...PageList::rules(),
        ];
    }

    public function filters(): CustomerFilters
    {
        $hasFamily = $this->validated('has_family');

        return new CustomerFilters(
            search: $this->validated('q'),
            due: $this->validated('due'),
            hasFamily: $hasFamily === null ? null : in_array($hasFamily, ['1', 'true'], true),
            archived: in_array($this->validated('archived'), ['1', 'true'], true),
            sort: $this->validated('sort') ?? '-created_at',
        );
    }
}
