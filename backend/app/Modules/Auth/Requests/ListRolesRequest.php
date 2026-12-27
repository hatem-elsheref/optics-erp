<?php

declare(strict_types=1);

namespace App\Modules\Auth\Requests;

use App\Modules\Auth\Models\Role;
use App\Shared\Http\PageList;
use Illuminate\Foundation\Http\FormRequest;

/** The role list, and the permission catalogue shown with it. */
final class ListRolesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewAny', Role::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'q' => ['nullable', 'string', 'max:255'],
            ...PageList::rules(),
        ];
    }
}
