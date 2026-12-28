<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Requests;

use App\Modules\Catalog\Enums\ProductKind;
use App\Modules\Catalog\Requests\Concerns\ValidatesProductInput;
use Illuminate\Foundation\Http\FormRequest;

/** Changes only the fields sent. */
final class UpdateProductRequest extends FormRequest
{
    use ValidatesProductInput;

    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('product'));
    }

    protected function partial(): bool
    {
        return true;
    }

    protected function kind(): ?ProductKind
    {
        if (! $this->has('kind')) {
            return $this->route('product')->kind;
        }

        $kind = $this->input('kind');

        return is_string($kind) ? ProductKind::tryFrom($kind) : null;
    }
}
