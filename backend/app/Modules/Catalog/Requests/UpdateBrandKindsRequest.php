<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Requests;

use App\Modules\Catalog\Data\BrandKindsData;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Requests\Concerns\ValidatesBrandKinds;
use Illuminate\Foundation\Http\FormRequest;

/** The kinds a brand is for, all of them, replacing those it had. */
final class UpdateBrandKindsRequest extends FormRequest
{
    use ValidatesBrandKinds;

    public function authorize(): bool
    {
        return $this->user()->can('create', Product::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return self::kindRules();
    }

    public function kindsData(): BrandKindsData
    {
        return new BrandKindsData($this->kinds());
    }
}
