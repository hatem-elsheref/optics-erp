<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Requests;

use App\Modules\Suppliers\Data\DateRange;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Shared\Http\PageList;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** A supplier's purchase history, per month (default) or per item. */
final class SupplierPurchasesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('view', $this->route('supplier'));
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'group' => ['nullable', Rule::in(['month', 'item'])],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            ...PageList::rules(),
        ];
    }

    public function byItem(): bool
    {
        return $this->validated('group') === 'item';
    }

    /** Whether the reader may see what things cost (PurchaseCosts): without it the costs are not even read. */
    public function seesCosts(): bool
    {
        return $this->user()->can('viewCosts', GoodsReceipt::class);
    }

    public function range(): DateRange
    {
        return new DateRange($this->validated('from'), $this->validated('to'));
    }
}
