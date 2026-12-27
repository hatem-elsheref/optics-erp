<?php

declare(strict_types=1);

namespace App\Modules\Dashboard\Requests;

use Illuminate\Foundation\Http\FormRequest;

final class ViewDashboardRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('dashboard.view');
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [];
    }
}
