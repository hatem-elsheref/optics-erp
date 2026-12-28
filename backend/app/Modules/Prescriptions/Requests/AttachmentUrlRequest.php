<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Requests;

use Illuminate\Foundation\Http\FormRequest;

/** A signed URL to open the route's attachment. */
final class AttachmentUrlRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('view', $this->route('attachment'));
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [];
    }
}
