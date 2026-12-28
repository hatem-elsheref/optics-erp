<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Requests;

use App\Shared\Http\PageList;
use Illuminate\Foundation\Http\FormRequest;

/** The route customer's prescription history. */
final class ListPrescriptionsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('view', $this->route('customer'));
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return PageList::rules();
    }
}
