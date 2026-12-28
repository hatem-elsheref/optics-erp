<?php

declare(strict_types=1);

namespace App\Modules\Stock\Requests;

use App\Modules\Stock\Models\StockLevel;
use Illuminate\Foundation\Http\FormRequest;

final class ViewValuationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewCosts', StockLevel::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [];
    }
}
