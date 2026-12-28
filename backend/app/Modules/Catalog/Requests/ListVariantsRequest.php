<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Requests;

use App\Modules\Catalog\Models\Product;
use Illuminate\Foundation\Http\FormRequest;

final class ListVariantsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewAny', Product::class);
    }

    /** `?ids=a,b,c` as a list; anything else is left for the rules to refuse. */
    protected function prepareForValidation(): void
    {
        $ids = $this->input('ids');

        if (is_string($ids)) {
            $this->merge(['ids' => array_values(array_filter(explode(',', $ids), fn (string $id): bool => $id !== ''))]);
        }
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'ids' => ['required', 'array', 'max:200'],
            'ids.*' => ['required', 'string', 'max:64'],
        ];
    }

    /** @return list<string> */
    public function ids(): array
    {
        return array_values($this->validated('ids'));
    }
}
