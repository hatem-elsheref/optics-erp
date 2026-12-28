<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Requests;

use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Models\Prescription;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/** Two different prescriptions `a` and `b` of the same customer (`different_customers`). */
final class CompareRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewAny', Customer::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'a' => ['required', 'string', 'exists:prescriptions,id'],
            'b' => ['required', 'string', 'different:a', 'exists:prescriptions,id'],
        ];
    }

    /** @return list<callable(Validator): void> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            $customers = Prescription::query()->whereKey([$this->input('a'), $this->input('b')])->distinct()->count('customer_id');
            if ($customers !== 1) {
                $validator->errors()->add('b', 'different_customers');
            }
        }];
    }
}
