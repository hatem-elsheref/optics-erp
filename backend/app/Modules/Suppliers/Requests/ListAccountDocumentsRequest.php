<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Requests;

use App\Modules\Suppliers\Data\AccountDocumentFilters;
use App\Modules\Suppliers\Enums\PaymentState;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Shared\Database\Sort;
use App\Shared\Http\PageList;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * The payments list (`GET /api/supplier-payments`: `status`, sort by `paid_on`) and the returns list
 * (`GET /api/supplier-returns`: `goods_receipt_id`, sort by `returned_on`), shop-wide (spec §15.1): `supplier_id`,
 * `q`, `from`/`to` on the document date, `sort` = the date (default newest first) | `amount`/`total` | `created_at`.
 */
final class ListAccountDocumentsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewAny', GoodsReceipt::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        $payments = $this->isPayments();

        return [
            'supplier_id' => ['nullable', 'string'],
            'status' => $payments ? ['nullable', Rule::in(array_column(PaymentState::cases(), 'value'))] : ['prohibited'],
            'goods_receipt_id' => $payments ? ['prohibited'] : ['nullable', 'string'],
            'q' => ['nullable', 'string', 'max:60'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'sort' => ['nullable', Rule::in($payments
                ? Sort::options('paid_on', 'amount', 'created_at')
                : Sort::options('returned_on', 'total', 'created_at'))],
            ...PageList::rules(),
        ];
    }

    public function filters(): AccountDocumentFilters
    {
        $date = fn (string $key): ?CarbonImmutable => $this->validated($key) === null
            ? null : CarbonImmutable::createFromFormat('!Y-m-d', $this->validated($key), 'Africa/Cairo');
        $lower = fn (string $key): ?string => $this->validated($key) === null ? null : strtolower($this->validated($key));

        return new AccountDocumentFilters(
            sort: $this->validated('sort') ?? ($this->isPayments() ? '-paid_on' : '-returned_on'),
            supplierId: $lower('supplier_id'),
            status: $this->validated('status'),
            receiptId: $lower('goods_receipt_id'),
            search: $this->validated('q'),
            from: $date('from'),
            to: $date('to'),
        );
    }

    private function isPayments(): bool
    {
        return $this->routeIs('supplier-payments.*');
    }
}
