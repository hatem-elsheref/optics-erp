<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Requests;

use App\Modules\Catalog\Enums\ProductKind;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Requests\Concerns\ValidatesProductInput;
use Illuminate\Foundation\Http\FormRequest;

final class StoreProductRequest extends FormRequest
{
    use ValidatesProductInput;

    public function authorize(): bool
    {
        return $this->user()->can('create', Product::class);
    }

    protected function partial(): bool
    {
        return false;
    }

    protected function kind(): ?ProductKind
    {
        $kind = $this->input('kind');

        return is_string($kind) ? ProductKind::tryFrom($kind) : null;
    }
}
