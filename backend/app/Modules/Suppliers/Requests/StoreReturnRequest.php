<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Requests;

use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Stock\Data\Move;
use App\Modules\Suppliers\Data\ReturnData;
use App\Modules\Suppliers\Data\ReturnLineData;
use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Modules\Suppliers\Models\Supplier;
use App\Shared\Documents\ClientRef;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * `POST /api/supplier-returns`. One line per variant (≤ 500). Linked (`goods_receipt_id`): no `unit_cost` on a line and
 * no `tax` (`prohibited`: both come from the receipt). `returned_on` never after today in Cairo (`date_in_future`).
 */
final class StoreReturnRequest extends FormRequest
{
    private const MAX_LINES = 500;

    public function authorize(): bool
    {
        return $this->user()->can('manage', GoodsReceipt::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'supplier_id' => ['required', 'string'],
            'goods_receipt_id' => ['nullable', 'string'],
            'returned_on' => ['required', 'date_format:Y-m-d'],
            'reason' => ['required', 'string', 'max:500'],
            'tax' => ['nullable', 'numeric', 'decimal:0,2', 'min:0', 'max:999999999999.99'],
            'lines' => ['required', 'array', 'list', 'max:'.self::MAX_LINES],
            'lines.*' => ['array'],
            'lines.*.variant_id' => ['required', 'string', 'distinct:ignore_case'],
            'lines.*.quantity' => ['required', 'integer', 'min:1', 'max:100000'],
            'client_ref' => ['nullable', 'string', 'ulid'],
            'lines.*.unit_cost' => ['nullable', 'bail', 'numeric', 'decimal:0,4', 'min:0', 'max:9999999999.9999', 'regex:'.Move::UNIT_COST],
        ];
    }

    /** @return list<callable(Validator): void> */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $on = $this->input('returned_on');
                $today = CarbonImmutable::now('Africa/Cairo')->toDateString();

                if (! $validator->errors()->has('returned_on') && is_string($on) && $on > $today) {
                    $validator->errors()->add('returned_on', 'date_in_future');
                }

                $supplier = $this->input('supplier_id');

                if (! $validator->errors()->has('supplier_id')
                    && ! (is_string($supplier) && Supplier::query()->whereKey(strtolower($supplier))->exists())) {
                    $validator->errors()->add('supplier_id', 'exists');
                }

                $this->checkLines($validator);
            },
        ];
    }

    public function returnData(): ReturnData
    {
        $receipt = $this->validated('goods_receipt_id');
        $tax = $this->validated('tax');

        return new ReturnData(
            supplierId: strtolower($this->validated('supplier_id')),
            receiptId: $receipt === null ? null : strtolower($receipt),
            returnedOn: CarbonImmutable::createFromFormat('!Y-m-d', $this->validated('returned_on'), 'Africa/Cairo'),
            reason: trim($this->validated('reason')),
            tax: $receipt === null ? (string) ($tax ?? '0') : null,
            lines: array_map(static fn (array $line): ReturnLineData => new ReturnLineData(
                variantId: strtolower($line['variant_id']),
                quantity: (int) $line['quantity'],
                unitCost: isset($line['unit_cost']) ? (string) $line['unit_cost'] : null,
            ), array_values($this->validated('lines'))),
            clientRef: ClientRef::from($this->validated('client_ref')),
        );
    }

    /** Linked: costs and tax come from the receipt. Variants known, in one read. */
    private function checkLines(Validator $validator): void
    {
        $linked = $this->filled('goods_receipt_id');
        $lines = $this->input('lines');

        if ($linked && $this->filled('tax')) {
            $validator->errors()->add('tax', 'prohibited');
        }

        if (! is_array($lines) || count($lines) > self::MAX_LINES) {
            return;
        }

        $ids = [];

        foreach ($lines as $i => $line) {
            if ($linked && is_array($line) && ($line['unit_cost'] ?? null) !== null) {
                $validator->errors()->add("lines.{$i}.unit_cost", 'prohibited');
            }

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
