<?php

declare(strict_types=1);

namespace App\Modules\Branches\Requests;

use App\Modules\Branches\Models\Branch;
use Illuminate\Foundation\Http\FormRequest;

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
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ];
    }
}
