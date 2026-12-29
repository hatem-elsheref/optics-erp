<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Requests;

use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Requests\Concerns\ValidatesSupplierInput;
use Illuminate\Foundation\Http\FormRequest;

final class StoreSupplierRequest extends FormRequest
{
    use ValidatesSupplierInput;

    public function authorize(): bool
    {
        return $this->user()->can('create', Supplier::class);
    }

    protected function partial(): bool
    {
        return false;
    }
}
