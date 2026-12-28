<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Requests;

use App\Modules\Prescriptions\Models\Prescription;
use Illuminate\Foundation\Http\FormRequest;

/** The examiner picker: for those who record prescriptions. */
final class ListExaminersRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('create', Prescription::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [];
    }
}
