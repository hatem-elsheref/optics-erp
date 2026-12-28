<?php

declare(strict_types=1);

namespace App\Modules\Stock\Requests;

use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Stock\Data\AdjustmentData;
use App\Modules\Stock\Data\AdjustmentLineData;
use App\Modules\Stock\Data\Move;
use App\Modules\Stock\Enums\AdjustmentReason;
use App\Modules\Stock\Models\StockAdjustment;
use App\Modules\Stock\Models\StockLevel;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * An adjustment of the current branch's stock. `opening` and `found` bring stock in: positive quantities, each with its
 * `unit_cost`. `damaged` and `lost` take it out: how many went, as a positive number. `count_correction` and `other`
 * are signed, and a line coming in may leave the cost out (the branch's average). Without `costs.view` nobody states a
 * cost: `unit_cost` is `prohibited`, and so are the reasons that need one. The document date is never in the future
 * (`date_in_future`, the day in Cairo).
 */
final class StoreAdjustmentRequest extends FormRequest
{
    private const MAX_LINES = 1000;

    private const MAX_QUANTITY = 1_000_000;

    public function authorize(): bool
    {
        return $this->user()->can('create', StockAdjustment::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        $reason = $this->reason();
        $rules = [
            'reason' => ['required', Rule::in(array_column(AdjustmentReason::cases(), 'value'))],
            'adjusted_on' => ['required', 'date_format:Y-m-d'],
            'note' => ['nullable', 'string', 'max:2000'],
            'lines' => ['required', 'array', 'list', 'max:'.self::MAX_LINES],
            'lines.*' => ['array'],
            'lines.*.variant_id' => ['required', 'string'],
        ];

        foreach ($this->lines() as $i => $line) {
            $rules["lines.{$i}.quantity"] = [
                'required', 'integer', 'max:'.self::MAX_QUANTITY,
                ...($reason === null || $reason->isCosted() || $reason->isLoss()
                    ? ['min:1']
                    : ['min:-'.self::MAX_QUANTITY, 'not_in:0']),
            ];
            $rules["lines.{$i}.unit_cost"] = $this->costRules($reason, $line);
        }

        return $rules;
    }

    /** @return list<callable(Validator): void> */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $on = $this->input('adjusted_on');

                if (! $validator->errors()->has('adjusted_on') && is_string($on)
                    && $on > CarbonImmutable::now('Africa/Cairo')->toDateString()) {
                    $validator->errors()->add('adjusted_on', 'date_in_future');
                }

                if ($this->reason()?->isCosted() && ! $this->seesCosts()) {
                    $validator->errors()->add('reason', 'prohibited');
                }

                $this->checkVariants($validator);
            },
        ];
    }

    public function adjustmentData(): AdjustmentData
    {
        $reason = AdjustmentReason::from($this->validated('reason'));

        return new AdjustmentData(
            reason: $reason,
            adjustedOn: CarbonImmutable::createFromFormat('!Y-m-d', $this->validated('adjusted_on'), 'Africa/Cairo'),
            note: $this->validated('note'),
            lines: array_map(fn (array $line): AdjustmentLineData => new AdjustmentLineData(
                variantId: $line['variant_id'],
                quantity: $reason->isLoss() ? -(int) $line['quantity'] : (int) $line['quantity'],
                unitCost: isset($line['unit_cost']) ? (string) $line['unit_cost'] : null,
            ), array_values($this->validated('lines'))),
        );
    }

    /** One read for the whole document, not an `exists` rule per line. */
    private function checkVariants(Validator $validator): void
    {
        $ids = [];

        foreach ($this->lines() as $i => $line) {
            if (is_string($line['variant_id'] ?? null)) {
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

    /**
     * @param  array<array-key, mixed>  $line
     * @return list<mixed>
     */
    private function costRules(?AdjustmentReason $reason, array $line): array
    {
        $quantity = $line['quantity'] ?? null;

        // Only what comes in has a cost of its own.
        if (! $this->seesCosts() || $reason?->isLoss() || (is_numeric($quantity) && $quantity < 0)) {
            return ['prohibited'];
        }

        return [
            $reason?->isCosted() ? 'required' : 'nullable',
            'bail', 'numeric', 'decimal:0,4', 'min:0', 'max:9999999999.9999', 'regex:'.Move::UNIT_COST,
        ];
    }

    private function reason(): ?AdjustmentReason
    {
        $reason = $this->input('reason');

        return is_string($reason) ? AdjustmentReason::tryFrom($reason) : null;
    }

    private function seesCosts(): bool
    {
        return $this->user()->can('viewCosts', StockLevel::class);
    }

    /** @return array<int, array<array-key, mixed>> the lines that are objects, up to the most accepted */
    private function lines(): array
    {
        $lines = $this->input('lines');

        return is_array($lines) && count($lines) <= self::MAX_LINES ? array_filter($lines, is_array(...)) : [];
    }
}
