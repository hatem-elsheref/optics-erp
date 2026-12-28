<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Requests\Concerns;

use App\Shared\Documents\Ean13;
use Closure;

/** The fields a variant of any kind may hold, the same for adding and changing one. */
trait ValidatesVariantInput
{
    /** @return array<string, list<mixed>> */
    private static function commonRules(): array
    {
        $barcode = static function (string $attribute, mixed $value, Closure $fail): void {
            if (is_string($value) && Ean13::normalise($value) === null) {
                $fail('invalid');
            }
        };

        return [
            'barcode' => ['bail', 'nullable', 'string', 'max:64', $barcode],
            'price' => ['nullable', 'numeric', 'decimal:0,2', 'min:0', 'max:999999999999.99'],
            'reorder_point' => ['nullable', 'integer', 'min:0', 'max:1000000'],
        ];
    }

    /** @return array<string, list<mixed>> */
    private static function frameRules(): array
    {
        return [
            'color_name' => ['nullable', 'string', 'max:60'],
            'color_code' => ['nullable', 'string', 'max:40'],
            'eye_size' => ['nullable', 'integer', 'between:1,999'],
            'bridge' => ['nullable', 'integer', 'between:1,999'],
            'temple' => ['nullable', 'integer', 'between:1,999'],
        ];
    }

    /**
     * Validated common fields in the form they are stored.
     *
     * @param  array<string, mixed>  $values
     * @return array<string, mixed>
     */
    private static function stored(array $values): array
    {
        if (isset($values['barcode'])) {
            $values['barcode'] = Ean13::normalise($values['barcode']);
        }

        if (isset($values['price'])) {
            $values['price'] = (string) $values['price'];
        }

        return $values;
    }
}
