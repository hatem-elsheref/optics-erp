<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Requests;

use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Stock\Data\Move;
use App\Modules\Suppliers\Data\ReceiptData;
use App\Modules\Suppliers\Data\ReceiptLineData;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Modules\Suppliers\Models\Supplier;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * A draft receipt, whole: `POST /api/receipts` and `PATCH /api/receipts/{id}` (which replaces the draft with it). Dates
 * are never after today in Cairo (`date_in_future`). At most 500 lines; a variant may appear on more than one.
 */
final class StoreReceiptRequest extends FormRequest
{
    public const MAX_LINES = 500;

    private const MAX_QUANTITY = 100_000;

    private const MONEY = ['numeric', 'decimal:0,2', 'min:0', 'max:999999999999.99'];

    public function authorize(): bool
    {
        return $this->user()->can('manage', GoodsReceipt::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'supplier_id' => ['required', 'string'],
            'supplier_invoice_no' => ['nullable', 'string', 'max:60'],
            'supplier_invoice_date' => ['nullable', 'date_format:Y-m-d'],
            'received_on' => ['required', 'date_format:Y-m-d'],
            'discount' => ['nullable', ...self::MONEY],
            'tax' => ['nullable', ...self::MONEY],
            'note' => ['nullable', 'string', 'max:2000'],
            'lines' => ['required', 'array', 'list', 'max:'.self::MAX_LINES],
            'lines.*' => ['array'],
            'lines.*.variant_id' => ['required', 'string'],
            'lines.*.quantity' => ['required', 'integer', 'min:1', 'max:'.self::MAX_QUANTITY],
            'lines.*.unit_cost' => ['required', 'bail', 'numeric', 'decimal:0,4', 'min:0', 'max:9999999999.9999', 'regex:'.Move::UNIT_COST],
        ];
    }

    /** @return list<callable(Validator): void> */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $today = CarbonImmutable::now('Africa/Cairo')->toDateString();

                foreach (['received_on', 'supplier_invoice_date'] as $field) {
                    $on = $this->input($field);

                    if (! $validator->errors()->has($field) && is_string($on) && $on > $today) {
                        $validator->errors()->add($field, 'date_in_future');
                    }
                }

                $supplier = $this->input('supplier_id');
                $known = is_string($supplier) && Supplier::query()->whereKey(strtolower($supplier))->exists();

                if (! $validator->errors()->has('supplier_id') && ! $known) {
                    $validator->errors()->add('supplier_id', 'exists');
                }

                $this->checkVariants($validator);
            },
        ];
    }

    public function receiptData(): ReceiptData
    {
        $invoiceDate = $this->validated('supplier_invoice_date');

        return new ReceiptData(
            supplierId: strtolower($this->validated('supplier_id')),
            supplierInvoiceNo: $this->validated('supplier_invoice_no'),
            supplierInvoiceDate: $invoiceDate === null ? null : CarbonImmutable::createFromFormat('!Y-m-d', $invoiceDate, 'Africa/Cairo'),
            receivedOn: CarbonImmutable::createFromFormat('!Y-m-d', $this->validated('received_on'), 'Africa/Cairo'),
            discount: (string) ($this->validated('discount') ?? '0'),
            tax: (string) ($this->validated('tax') ?? '0'),
            note: $this->validated('note'),
            lines: array_map(fn (array $line): ReceiptLineData => new ReceiptLineData(
                variantId: $line['variant_id'],
                quantity: (int) $line['quantity'],
                unitCost: (string) $line['unit_cost'],
            ), array_values($this->validated('lines'))),
        );
    }

    /** One read for the whole document, not an `exists` rule per line. */
    private function checkVariants(Validator $validator): void
    {
        $lines = $this->input('lines');

        if (! is_array($lines) || count($lines) > self::MAX_LINES) {
            return;
        }

        $ids = [];

        foreach ($lines as $i => $line) {
            if (is_array($line) && is_string($line['variant_id'] ?? null)) {
                $ids[$i] = strtolower($line['variant_id']);
            }
        }

        $known = ProductVariant::query()->whereKey(array_values($ids))->pluck('id')->flip();

        foreach ($ids as $i => $id) {
            if (! $known->has($id)) {
                $validator->errors()->add("lines.{$i}.variant_id", 'exists');
            }
        }
    }
}
