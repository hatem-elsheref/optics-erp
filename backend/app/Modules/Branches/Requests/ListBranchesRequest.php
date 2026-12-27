<?php

declare(strict_types=1);

namespace App\Modules\Branches\Requests;

use App\Modules\Branches\Data\BranchFilters;
use App\Modules\Branches\Models\Branch;
use App\Shared\Database\Sort;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class ListBranchesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewAny', Branch::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'q' => ['nullable', 'string', 'max:255'],
            'status' => ['nullable', 'in:active,inactive'],
            'sort' => ['nullable', Rule::in(Sort::options('code', 'name', 'created_at'))],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ];
    }

    public function filters(): BranchFilters
    {
        $status = $this->validated('status');

        return new BranchFilters(
            search: $this->validated('q'),
            isActive: $status === null ? null : $status === 'active',
            sort: $this->validated('sort') ?? 'code',
        );
    }
}
