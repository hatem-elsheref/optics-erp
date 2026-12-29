<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Requests;

use App\Modules\Suppliers\Data\OpeningBalanceData;
use Brick\Math\BigDecimal;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * `{amount, occurred_on}`: what was owed (negative: a credit with the supplier), at most 2 places, never zero
 * (`not_zero`), within DECIMAL(14,2); dated any day up to today in Cairo (`date_in_future`).
 */
final class OpeningBalanceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('supplier'));
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'amount' => ['required', 'decimal:0,2', 'between:-999999999999.99,999999999999.99'],
            'occurred_on' => ['required', 'date_format:Y-m-d'],
        ];
    }

    /** @return list<callable(Validator): void> */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $amount = $this->input('amount');

                if (! $validator->errors()->has('amount') && BigDecimal::of((string) $amount)->isZero()) {
                    $validator->errors()->add('amount', 'not_zero');
                }

                $on = $this->input('occurred_on');

                if (! $validator->errors()->has('occurred_on') && is_string($on)
                    && $on > CarbonImmutable::now('Africa/Cairo')->toDateString()) {
                    $validator->errors()->add('occurred_on', 'date_in_future');
                }
            },
        ];
    }

    public function openingBalance(): OpeningBalanceData
    {
        return new OpeningBalanceData(
            (string) $this->validated('amount'),
            CarbonImmutable::createFromFormat('!Y-m-d', $this->validated('occurred_on')),
        );
    }
}
