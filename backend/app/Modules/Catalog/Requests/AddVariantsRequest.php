<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Requests;

use App\Modules\Catalog\Actions\AddVariants;
use App\Modules\Catalog\Data\NewVariantsData;
use App\Modules\Catalog\Data\VariantData;
use App\Modules\Catalog\Enums\ProductKind;
use App\Modules\Catalog\Requests\Concerns\ValidatesVariantInput;
use App\Modules\Catalog\Support\PowerGrid;
use App\Shared\Http\ApiError;
use App\Shared\Optics\OpticalRanges;
use Brick\Math\BigDecimal;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Either `variants` (one or a list) or, for lenses, a power `grid`. A field of another kind is `prohibited`. Each
 * variant's rules are written under its own index, so they can depend on what else it holds.
 */
final class AddVariantsRequest extends FormRequest
{
    use ValidatesVariantInput;

    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('product'));
    }

    private function kind(): ProductKind
    {
        return $this->route('product')->kind;
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        $variants = $this->input('variants');

        // Refused before thousands of rules are written for them.
        if (is_array($variants) && count($variants) > AddVariants::MAX_NEW) {
            return ['variants' => [static fn () => ApiError::make('variants', 'grid_too_large', ['max' => AddVariants::MAX_NEW])]];
        }

        $lens = in_array($this->kind(), [ProductKind::SpectacleLens, ProductKind::ContactLens], true);
        $rules = [
            'variants' => ['required_without:grid', 'prohibits:grid', 'array', 'list'],
            'grid' => $lens ? ['array'] : ['prohibited'],
        ];

        if ($lens && $this->has('grid')) {
            $rules += $this->gridRules();
        }

        if (is_array($variants) && array_is_list($variants)) {
            foreach ($variants as $i => $variant) {
                $rules["variants.{$i}"] = ['array'];

                foreach ($this->variantRules("variants.{$i}.", is_array($variant) ? $variant : []) as $field => $fieldRules) {
                    $rules["variants.{$i}.{$field}"] = $fieldRules;
                }
            }
        }

        return $rules;
    }

    /**
     * @param  array<array-key, mixed>  $variant  as sent
     * @return array<string, list<mixed>>
     */
    private function variantRules(string $prefix, array $variant): array
    {
        $kind = $this->kind();
        $rules = array_fill_keys(VariantData::ATTRIBUTES, ['prohibited']);

        if ($kind === ProductKind::Frame || $kind === ProductKind::Sunglasses) {
            $rules = [...$rules, ...self::frameRules()];
            // Something has to tell it apart on the shelf.
            $rules['color_name'][] = "required_without_all:{$prefix}color_code,{$prefix}eye_size";
        } elseif ($kind === ProductKind::SpectacleLens || $kind === ProductKind::ContactLens) {
            $rules['sph'] = ['required', ...OpticalRanges::rules('sph')];
            $rules['cyl'] = ['nullable', ...OpticalRanges::rules('cyl'), OpticalRanges::notZero()];
            $rules['axis'] = ($variant['cyl'] ?? null) === null
                ? ['prohibited']
                : ["required_with:{$prefix}cyl", 'integer', OpticalRanges::rules('axis')[1]];
            $rules['add'] = ['nullable', ...OpticalRanges::rules('add')];

            if ($kind === ProductKind::ContactLens) {
                $rules['bc'] = ['nullable', ...OpticalRanges::rules('bc')];
                $rules['dia'] = ['nullable', ...OpticalRanges::rules('dia')];
            }
        } else {
            $rules['variant_label'] = ['required', 'string', 'max:80'];
        }

        return [...$rules, ...self::commonRules()];
    }

    /** @return array<string, list<mixed>> */
    private function gridRules(): array
    {
        $contact = $this->kind() === ProductKind::ContactLens;
        $cylinder = array_filter(
            [$this->input('grid.cyl_from'), $this->input('grid.cyl_to')],
            static fn (mixed $end): bool => is_numeric($end) && ! BigDecimal::of((string) $end)->isZero(),
        ) !== [];

        return [
            'grid.sph_from' => ['required', ...OpticalRanges::rules('sph')],
            'grid.sph_to' => ['required', ...OpticalRanges::rules('sph')],
            'grid.cyl_from' => ['nullable', 'required_with:grid.cyl_to', ...OpticalRanges::rules('cyl')],
            'grid.cyl_to' => ['nullable', 'required_with:grid.cyl_from', ...OpticalRanges::rules('cyl')],
            'grid.axis' => [$cylinder ? 'required_with:grid.cyl_from,grid.cyl_to' : 'nullable', 'integer', OpticalRanges::rules('axis')[1]],
            'grid.add' => ['nullable', ...OpticalRanges::rules('add')],
            'grid.bc' => $contact ? ['nullable', ...OpticalRanges::rules('bc')] : ['prohibited'],
            'grid.dia' => $contact ? ['nullable', ...OpticalRanges::rules('dia')] : ['prohibited'],
        ];
    }

    public function newVariants(): NewVariantsData
    {
        $grid = $this->validated('grid');

        if ($grid === null) {
            $variants = array_map(self::variant(...), array_values($this->validated('variants')));
        } else {
            $spec = array_map(static fn (mixed $value): ?string => $value === null ? null : (string) $value, $grid);
            $variants = array_map(static fn (array $entry): VariantData => new VariantData($entry), PowerGrid::expand($spec));
        }

        return new NewVariantsData($this->kind(), $variants, fromGrid: $grid !== null);
    }

    /** @param  array<string, mixed>  $variant  validated */
    private static function variant(array $variant): VariantData
    {
        $fields = [...VariantData::ATTRIBUTES, ...array_keys(self::commonRules())];
        $values = array_filter(array_intersect_key($variant, array_flip($fields)), static fn (mixed $value) => $value !== null);

        foreach (['sph', 'cyl', 'add', 'bc', 'dia'] as $power) {
            if (isset($values[$power])) {
                $values[$power] = OpticalRanges::format((string) $values[$power], $power);
            }
        }

        return new VariantData(self::stored($values));
    }
}
