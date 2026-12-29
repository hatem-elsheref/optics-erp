<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Requests;

use App\Modules\Suppliers\Requests\Concerns\ValidatesSupplierInput;
use Illuminate\Foundation\Http\FormRequest;

/** Changes only the fields sent. */
final class UpdateSupplierRequest extends FormRequest
{
    use ValidatesSupplierInput;

    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('supplier'));
    }

    protected function partial(): bool
    {
        return true;
    }
}
