<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Requests;

use App\Modules\Prescriptions\Models\PrescriptionAttachment;
use App\Shared\Http\PageList;
use Illuminate\Foundation\Http\FormRequest;

/** The route customer's attachments, optionally those of one prescription. */
final class ListAttachmentsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewAny', PrescriptionAttachment::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'prescription_id' => ['nullable', 'string'],
            ...PageList::rules(),
        ];
    }
}
