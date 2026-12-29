<?php

declare(strict_types=1);

namespace App\Modules\Stock\Requests;

use App\Modules\Branches\Models\Branch;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Stock\Data\TransferData;
use App\Modules\Stock\Data\TransferLineData;
use App\Modules\Stock\Models\StockTransfer;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Documents\ClientRef;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * A transfer from the current branch (`X-Branch-Id`) to another branch of the shop: `same_branch` for itself,
 * `branch_inactive` for one switched off. One line per variant (`distinct`), a positive quantity each.
 */
final class StoreTransferRequest extends FormRequest
{
    private const MAX_LINES = 1000;

    private const MAX_QUANTITY = 1_000_000;

    public function authorize(): bool
    {
        return $this->user()->can('create', StockTransfer::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'to_branch_id' => ['required', 'string', 'exists:branches,id'],
            'note' => ['nullable', 'string', 'max:2000'],
            'lines' => ['required', 'array', 'list', 'max:'.self::MAX_LINES],
            'lines.*' => ['array'],
            'lines.*.variant_id' => ['required', 'string', 'distinct:ignore_case'],
            'lines.*.quantity' => ['required', 'integer', 'min:1', 'max:'.self::MAX_QUANTITY],
            'client_ref' => ['nullable', 'string', 'ulid'],
        ];
    }

    /** @return list<callable(Validator): void> */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $this->checkDestination($validator);
                $this->checkVariants($validator);
            },
        ];
    }

    public function transferData(): TransferData
    {
        return new TransferData(
            toBranchId: strtolower($this->validated('to_branch_id')),
            note: $this->validated('note'),
            lines: array_map(fn (array $line): TransferLineData => new TransferLineData(
                variantId: $line['variant_id'],
                quantity: (int) $line['quantity'],
            ), array_values($this->validated('lines'))),
            clientRef: ClientRef::from($this->validated('client_ref')),
        );
    }

    private function checkDestination(Validator $validator): void
    {
        $to = $this->input('to_branch_id');

        if ($validator->errors()->has('to_branch_id') || ! is_string($to)) {
            return;
        }

        if (strtolower($to) === app(CurrentBranch::class)->id()) {
            $validator->errors()->add('to_branch_id', 'same_branch');
        } elseif (! Branch::query()->whereKey(strtolower($to))->where('is_active', true)->exists()) {
            $validator->errors()->add('to_branch_id', 'branch_inactive');
        }
    }

    /** One read for the whole document, not an `exists` rule per line. */
    private function checkVariants(Validator $validator): void
    {
        $lines = $this->input('lines');
        $ids = [];

        foreach (is_array($lines) && count($lines) <= self::MAX_LINES ? $lines : [] as $i => $line) {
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
