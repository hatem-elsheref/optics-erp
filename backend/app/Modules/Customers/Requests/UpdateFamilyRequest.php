<?php

declare(strict_types=1);

namespace App\Modules\Customers\Requests;

use App\Modules\Customers\Data\FamilyData;
use Illuminate\Foundation\Http\FormRequest;

/** Renames the family or makes another member holder; only what is sent changes. */
final class UpdateFamilyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('family'));
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'nullable', 'string', 'max:120'],
            'holder_id' => ['sometimes', 'required', 'string'],
        ];
    }

    public function familyData(): FamilyData
    {
        $name = $this->validated('name');

        return new FamilyData(
            provided: array_values(array_intersect(FamilyData::FIELDS, array_keys($this->validated()))),
            name: is_string($name) && trim($name) !== '' ? trim($name) : null,
            holderId: $this->validated('holder_id'),
        );
    }
}
