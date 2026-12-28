<?php

declare(strict_types=1);

namespace App\Modules\Customers\Requests;

use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Requests\Concerns\ValidatesCustomerInput;
use Illuminate\Foundation\Http\FormRequest;

/** Creates a customer in the current branch. */
final class StoreCustomerRequest extends FormRequest
{
    use ValidatesCustomerInput;

    public function authorize(): bool
    {
        return $this->user()->can('create', Customer::class);
    }

    protected function partial(): bool
    {
        return false;
    }
}
