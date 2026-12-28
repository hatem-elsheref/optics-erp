<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Requests;

use App\Modules\Catalog\Data\VariantData;
use App\Modules\Catalog\Enums\ProductKind;
use App\Modules\Catalog\Requests\Concerns\ValidatesVariantInput;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Changes only the fields sent: price, reorder point, barcode, `archived`, and a frame's colour and size. A lens's powers
 * and a size label make the variant what it is: they are `prohibited`.
 */
final class UpdateVariantRequest extends FormRequest
{
    use ValidatesVariantInput;

    public function authorize(): bool
    {
        return $this->user()->can('update', $this->route('variant')->product);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        $rules = array_fill_keys(VariantData::ATTRIBUTES, ['prohibited']);
        $editable = self::commonRules();

        if (in_array($this->route('variant')->product->kind, [ProductKind::Frame, ProductKind::Sunglasses], true)) {
            $editable += self::frameRules();
        }

        foreach ($editable as $field => $fieldRules) {
            $rules[$field] = ['sometimes', ...$fieldRules];
        }

        return [...$rules, 'archived' => ['sometimes', 'required', 'boolean']];
    }

    public function variantData(): VariantData
    {
        $fields = [...VariantData::FRAME, ...array_keys(self::commonRules()), 'archived'];
        $values = array_intersect_key($this->validated(), array_flip($fields));

        if (isset($values['archived'])) {
            $values['archived'] = (bool) $values['archived'];
        }

        return new VariantData(self::stored($values));
    }
}
