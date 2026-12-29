<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Requests;

use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Shared\Http\PageList;
use Illuminate\Foundation\Http\FormRequest;

/**
 * The last prices paid to a supplier, either way only with a right to costs. With `variant_ids`: those variants (at most
 * 500), for a receipt form prefilling its lines. Without: the paged search on the supplier's page (also `suppliers.view`).
 */
final class SupplierPricesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewCosts', GoodsReceipt::class)
            && ($this->byVariants() || $this->user()->can('view', $this->route('supplier')));
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return $this->byVariants()
            ? ['variant_ids' => ['required', 'string', 'max:15000']]
            : ['q' => ['nullable', 'string', 'max:255'], ...PageList::rules()];
    }

    public function byVariants(): bool
    {
        return $this->has('variant_ids');
    }

    /** @return list<string> */
    public function variantIds(): array
    {
        $ids = array_filter(array_map(fn (string $id): string => strtolower(trim($id)), explode(',', $this->validated('variant_ids'))));

        return array_slice(array_values(array_unique($ids)), 0, 500);
    }
}
