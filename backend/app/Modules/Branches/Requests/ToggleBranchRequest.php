<?php

declare(strict_types=1);

namespace App\Modules\Branches\Requests;

use Illuminate\Foundation\Http\FormRequest;

/** Activate and deactivate: no input, the path says it all. */
final class ToggleBranchRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('branch'));
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [];
    }
}
