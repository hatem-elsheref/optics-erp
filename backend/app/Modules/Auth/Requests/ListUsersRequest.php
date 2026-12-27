<?php

declare(strict_types=1);

namespace App\Modules\Auth\Requests;

use App\Modules\Auth\Data\UserFilters;
use App\Modules\Auth\Models\User;
use App\Shared\Database\Sort;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class ListUsersRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewAny', User::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'q' => ['nullable', 'string', 'max:255'],
            // The older name of q, which wins over it.
            'search' => ['nullable', 'string', 'max:255'],
            'role_id' => ['nullable', 'ulid'],
            'branch_id' => ['nullable', 'ulid'],
            'status' => ['nullable', 'in:active,inactive'],
            'sort' => ['nullable', Rule::in(Sort::options('name', 'created_at', 'last_login_at'))],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ];
    }

    public function filters(): UserFilters
    {
        $status = $this->validated('status');

        return new UserFilters(
            search: $this->validated('q') ?? $this->validated('search'),
            roleId: $this->validated('role_id'),
            branchId: $this->validated('branch_id'),
            isActive: $status === null ? null : $status === 'active',
            sort: $this->validated('sort') ?? 'name',
        );
    }
}
