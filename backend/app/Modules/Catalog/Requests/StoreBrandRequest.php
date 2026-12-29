<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Requests;

use App\Modules\Catalog\Data\BrandData;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Requests\Concerns\ValidatesBrandKinds;
use App\Modules\Catalog\Requests\Concerns\ValidatesCatalogName;
use App\Shared\Text\ArabicSearch;
use Closure;
use Illuminate\Foundation\Http\FormRequest;

/** Names that differ only in how Arabic is written are one brand. */
final class StoreBrandRequest extends FormRequest
{
    use ValidatesBrandKinds;
    use ValidatesCatalogName;

    public function authorize(): bool
    {
        return $this->user()->can('create', Product::class);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        $new = static function (string $attribute, mixed $value, Closure $fail): void {
            if (is_string($value) && Brand::query()->where('name_search', ArabicSearch::normalise($value))->exists()) {
                $fail('unique');
            }
        };

        return ['name' => ['bail', 'required', 'string', 'max:80', self::written(), $new], ...self::kindRules()];
    }

    public function brandData(): BrandData
    {
        return new BrandData((string) $this->validated('name'), $this->kinds());
    }
}
