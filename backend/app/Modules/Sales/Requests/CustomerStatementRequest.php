<?php

declare(strict_types=1);

namespace App\Modules\Sales\Requests;

use App\Modules\Sales\Data\DateRange;
use App\Shared\Http\PageList;
use Illuminate\Foundation\Http\FormRequest;

/** A customer's statement, on screen or as a file. `from`/`to` bound the document dates. */
final class CustomerStatementRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('view', $this->route('customer'));
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            ...PageList::rules(),
        ];
    }

    public function range(): DateRange
    {
        return new DateRange($this->validated('from'), $this->validated('to'));
    }
}
