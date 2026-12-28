<?php

declare(strict_types=1);

namespace App\Modules\Stock\Requests;

use App\Modules\Stock\Models\StockLevel;
use App\Shared\Http\PageList;
use Illuminate\Foundation\Http\FormRequest;

/** Reading a variant's stock or the adjustments. */
final class ViewStockRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewAny', StockLevel::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return PageList::rules();
    }
}
