<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Requests\Concerns;

use App\Modules\Catalog\Data\ProductData;
use App\Modules\Catalog\Enums\Coating;
use App\Modules\Catalog\Enums\FrameGender;
use App\Modules\Catalog\Enums\LensDesign;
use App\Modules\Catalog\Enums\LensIndex;
use App\Modules\Catalog\Enums\Material;
use App\Modules\Catalog\Enums\ProductKind;
use App\Modules\Catalog\Enums\Replacement;
use App\Modules\Catalog\Enums\Rim;
use App\Modules\Catalog\Enums\StockMode;
use App\Modules\Catalog\Models\Brand;
use BackedEnum;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\In;

/**
 * What a product may hold, the same for adding and changing one. A change validates only the fields it sends. A field
 * of another kind is `prohibited` (spec §7.2).
 */
trait ValidatesProductInput
{
    use ValidatesCatalogName;

    /** A change sends only what it changes. */
    abstract protected function partial(): bool;

    /** The kind the product will be; null when the one sent is no kind. */
    abstract protected function kind(): ?ProductKind;

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        $kind = $this->kind();
        $stockModes = $kind === ProductKind::SpectacleLens ? StockMode::cases() : [StockMode::Stocked];

        $rules = [
            'kind' => ['required', self::oneOf(ProductKind::cases())],
            'brand_id' => ['nullable', 'string', Rule::exists(Brand::class, 'id')],
            'name' => ['required', 'string', 'max:120', self::written()],
            'description' => ['nullable', 'string', 'max:2000'],
            'stock_mode' => ['required', self::oneOf($stockModes)],
            'price' => ['required', 'numeric', 'decimal:0,2', 'min:0', 'max:999999999999.99'],
            'vat_rate' => ['required', 'numeric', 'decimal:0,2', 'min:0', 'max:100'],
            'eta_item_code' => ['nullable', 'string', 'max:100'],
            'unit' => ['required', 'string', 'max:8'],
            'reorder_point' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'material' => ['nullable', self::oneOf(Material::cases())],
            'rim' => ['nullable', self::oneOf(Rim::cases())],
            'gender' => ['nullable', self::oneOf(FrameGender::cases())],
            'lens_design' => ['nullable', self::oneOf(LensDesign::cases())],
            'lens_index' => ['nullable', self::oneOf(LensIndex::cases())],
            'coatings' => ['nullable', 'array', 'list'],
            'coatings.*' => ['distinct', self::oneOf(Coating::cases())],
            'replacement' => ['nullable', self::oneOf(Replacement::cases())],
            'pack_size' => ['nullable', 'integer', 'min:1', 'max:1000'],
        ];

        if ($kind !== null) {
            foreach (array_diff(ProductData::kindFields(), ProductData::fieldsOf($kind)) as $field) {
                $rules[$field] = ['prohibited'];
                unset($rules[$field.'.*']);
            }
        }

        // The columns with a default need not be sent; a change need not send anything.
        $optional = $this->partial() ? array_keys($rules) : ['stock_mode', 'vat_rate', 'unit'];

        foreach ($optional as $field) {
            if ($field !== 'coatings.*') {
                array_unshift($rules[$field], 'sometimes');
            }
        }

        return $rules;
    }

    /** @param  array<int, BackedEnum>  $cases */
    private static function oneOf(array $cases): In
    {
        return Rule::in(array_column($cases, 'value'));
    }

    public function productData(): ProductData
    {
        $values = array_intersect_key($this->validated(), array_flip(ProductData::FIELDS));

        foreach (['price', 'vat_rate'] as $money) {
            if (isset($values[$money])) {
                $values[$money] = (string) $values[$money];
            }
        }

        return new ProductData($values);
    }
}
