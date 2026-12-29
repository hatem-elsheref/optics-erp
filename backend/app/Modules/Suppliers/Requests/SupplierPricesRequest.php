<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Requests;

use App\Modules\Suppliers\Models\GoodsReceipt;
use Illuminate\Foundation\Http\FormRequest;

/** The last prices of some variants from one supplier: a receipt form prefilling its lines. At most 500 ids. */
final class SupplierPricesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewCosts', GoodsReceipt::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return ['variant_ids' => ['required', 'string', 'max:15000']];
    }

    /** @return list<string> */
    public function variantIds(): array
    {
        $ids = array_filter(array_map(fn (string $id): string => strtolower(trim($id)), explode(',', $this->validated('variant_ids'))));

        return array_slice(array_values(array_unique($ids)), 0, 500);
    }
}
