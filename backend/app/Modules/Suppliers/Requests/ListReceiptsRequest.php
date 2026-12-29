<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Requests;

use App\Modules\Suppliers\Data\ReceiptFilters;
use App\Modules\Suppliers\Enums\PaymentStatus;
use App\Modules\Suppliers\Enums\ReceiptStatus;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Shared\Database\Sort;
use App\Shared\Http\PageList;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * The receipts list: the current branch, or with `all_branches` every branch the person may work in. `payment_status`
 * takes one or more of unpaid, partial, paid, comma separated (posted receipts only). `from`/`to` bound `received_on`.
 */
final class ListReceiptsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewAny', GoodsReceipt::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'all_branches' => ['nullable', Rule::in(['1', '0', 'true', 'false'])],
            'supplier_id' => ['nullable', 'string'],
            'status' => ['nullable', Rule::in(array_column(ReceiptStatus::cases(), 'value'))],
            'payment_status' => ['nullable', 'string'],
            'q' => ['nullable', 'string', 'max:60'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'sort' => ['nullable', Rule::in(Sort::options('received_on', 'total', 'created_at'))],
            ...PageList::rules(),
        ];
    }

    /** @return list<callable(Validator): void> */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                foreach ($this->paymentStatuses() as $status) {
                    if (PaymentStatus::tryFrom($status) === null) {
                        $validator->errors()->add('payment_status', 'in');

                        return;
                    }
                }
            },
        ];
    }

    public function filters(): ReceiptFilters
    {
        $date = fn (string $key): ?CarbonImmutable => $this->validated($key) === null
            ? null : CarbonImmutable::createFromFormat('!Y-m-d', $this->validated($key), 'Africa/Cairo');
        $status = $this->validated('status');

        return new ReceiptFilters(
            allBranches: in_array($this->validated('all_branches'), ['1', 'true'], true),
            supplierId: $this->validated('supplier_id'),
            status: $status === null ? null : ReceiptStatus::from($status),
            paymentStatuses: array_map(PaymentStatus::from(...), $this->paymentStatuses()),
            search: $this->validated('q'),
            from: $date('from'),
            to: $date('to'),
            sort: $this->validated('sort') ?? '-received_on',
        );
    }

    /** @return list<string> */
    private function paymentStatuses(): array
    {
        $value = $this->input('payment_status');

        return is_string($value) && trim($value) !== '' ? array_values(array_unique(array_map(trim(...), explode(',', $value)))) : [];
    }
}
