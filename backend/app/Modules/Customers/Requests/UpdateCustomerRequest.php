<?php

declare(strict_types=1);

namespace App\Modules\Customers\Requests;

use App\Modules\Customers\Requests\Concerns\ValidatesCustomerInput;
use Illuminate\Foundation\Http\FormRequest;

/** Changes only the fields sent. */
final class UpdateCustomerRequest extends FormRequest
{
    use ValidatesCustomerInput;

    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('customer'));
    }

    protected function partial(): bool
    {
        return true;
    }
}
