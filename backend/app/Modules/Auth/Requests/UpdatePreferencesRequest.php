<?php

declare(strict_types=1);

namespace App\Modules\Auth\Requests;

use App\Modules\Auth\Data\Preferences;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class UpdatePreferencesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'locale' => ['required', 'string', Rule::in((array) config('blueprint.locales'))],
        ];
    }

    public function preferences(): Preferences
    {
        return new Preferences($this->validated('locale'));
    }
}
