<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Requests;

use Illuminate\Foundation\Http\FormRequest;

final class RemoveAttachmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('delete', $this->route('attachment'));
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [];
    }
}
