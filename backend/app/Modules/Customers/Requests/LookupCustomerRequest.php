<?php

declare(strict_types=1);

namespace App\Modules\Customers\Requests;

use App\Modules\Customers\Models\Customer;
use App\Shared\Phone\Phone;
use Closure;
use Illuminate\Foundation\Http\FormRequest;

final class LookupCustomerRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('viewAny', Customer::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            'phone' => [
                'bail', 'required', 'string', 'max:64',
                static function (string $attribute, mixed $value, Closure $fail): void {
                    if (Phone::parse($value) === null) {
                        $fail('phone_invalid');
                    }
                },
            ],
        ];
    }

    public function phone(): string
    {
        return $this->validated('phone');
    }
}
