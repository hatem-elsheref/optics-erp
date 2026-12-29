<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Requests;

use App\Modules\Suppliers\Data\Allocation;
use App\Modules\Suppliers\Data\PaymentData;
use App\Modules\Suppliers\Enums\PaymentMethod;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Models\SupplierPayment;
use App\Shared\Documents\ClientRef;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * `POST /api/supplier-payments`. A cheque needs both `cheque_no` and `cheque_due_on` (`cheque_fields_required`; the due
 * date may be later than today); other methods take neither (`prohibited`). `paid_on` is never after today in Cairo
 * (`date_in_future`). `allocations` absent: the oldest receipts first; present: exactly those (≤ 500, one per receipt),
 * funded by this payment only; `[]` records an advance with nothing allocated.
 */
final class StorePaymentRequest extends FormRequest
{
    private const MONEY = ['numeric', 'decimal:0,2', 'min:0.01', 'max:999999999999.99'];

    public function authorize(): bool
    {
        return $this->user()->can('create', SupplierPayment::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'supplier_id' => ['required', 'string'],
            'amount' => ['required', ...self::MONEY],
            'method' => ['required', Rule::in(array_column(PaymentMethod::cases(), 'value'))],
            'reference' => ['nullable', 'string', 'max:120'],
            'cheque_no' => ['nullable', 'string', 'max:60'],
            'cheque_due_on' => ['nullable', 'date_format:Y-m-d'],
            'paid_on' => ['required', 'date_format:Y-m-d'],
            'note' => ['nullable', 'string', 'max:2000'],
            'allocations' => ['nullable', 'array', 'list', 'max:500'],
            'allocations.*' => ['array'],
            'allocations.*.receipt_id' => ['required', 'string', 'distinct'],
            'allocations.*.amount' => ['required', ...self::MONEY],
            'client_ref' => ['nullable', 'string', 'ulid'],
        ];
    }

    /** @return list<callable(Validator): void> */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $paidOn = $this->input('paid_on');
                $today = CarbonImmutable::now('Africa/Cairo')->toDateString();

                if (! $validator->errors()->has('paid_on') && is_string($paidOn) && $paidOn > $today) {
                    $validator->errors()->add('paid_on', 'date_in_future');
                }

                $supplier = $this->input('supplier_id');

                if (! $validator->errors()->has('supplier_id')
                    && ! (is_string($supplier) && Supplier::query()->whereKey(strtolower($supplier))->exists())) {
                    $validator->errors()->add('supplier_id', 'exists');
                }

                $cheque = $this->input('method') === PaymentMethod::Cheque->value;

                foreach (['cheque_no', 'cheque_due_on'] as $field) {
                    $filled = $this->filled($field);

                    if ($cheque && ! $filled && ! $validator->errors()->has($field)) {
                        $validator->errors()->add($field, 'cheque_fields_required');
                    } elseif (! $cheque && $filled) {
                        $validator->errors()->add($field, 'prohibited');
                    }
                }
            },
        ];
    }

    public function paymentData(): PaymentData
    {
        $due = $this->validated('cheque_due_on');
        $allocations = $this->validated('allocations');

        return new PaymentData(
            supplierId: strtolower($this->validated('supplier_id')),
            amount: (string) $this->validated('amount'),
            method: PaymentMethod::from($this->validated('method')),
            reference: $this->validated('reference'),
            chequeNo: $this->validated('cheque_no'),
            chequeDueOn: $due === null ? null : CarbonImmutable::createFromFormat('!Y-m-d', $due, 'Africa/Cairo'),
            paidOn: CarbonImmutable::createFromFormat('!Y-m-d', $this->validated('paid_on'), 'Africa/Cairo'),
            note: $this->validated('note'),
            allocations: $allocations === null ? null : array_map(
                static fn (array $a): Allocation => new Allocation(strtolower($a['receipt_id']), (string) $a['amount']),
                array_values($allocations),
            ),
            clientRef: ClientRef::from($this->validated('client_ref')),
        );
    }
}
