<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Requests;

use App\Modules\Catalog\Models\Product;
use Illuminate\Foundation\Http\FormRequest;

final class LookupBarcodeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewAny', Product::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return ['barcode' => ['required', 'string', 'max:64']];
    }
}
