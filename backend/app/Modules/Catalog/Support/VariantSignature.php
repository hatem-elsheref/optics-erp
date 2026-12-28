<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Support;

use App\Modules\Catalog\Enums\ProductKind;
use App\Shared\Optics\OpticalRanges;

/**
 * What tells one variant of a product from another, as one string, unique per product: the kind's attributes in a fixed
 * order, trimmed, lowercase, powers with fixed decimals. A missing, null or blank value is an empty place.
 */
final class VariantSignature
{
    /**
     * @param  array<string, mixed>  $attributes  validated values: a power must be on its field's places; other keys are
     *                                            ignored
     */
    public static function for(ProductKind $kind, array $attributes): string
    {
        $fields = match ($kind) {
            ProductKind::Frame, ProductKind::Sunglasses => ['color_code', 'color_name', 'eye_size', 'bridge', 'temple'],
            ProductKind::SpectacleLens => ['sph', 'cyl', 'axis', 'add'],
            ProductKind::ContactLens => ['sph', 'cyl', 'axis', 'add', 'bc', 'dia'],
            ProductKind::Solution, ProductKind::Accessory => ['variant_label'],
        };

        return implode('|', array_map(static fn (string $field): string => self::part($field, $attributes[$field] ?? null), $fields));
    }

    private static function part(string $field, mixed $value): string
    {
        $value = trim((string) $value);

        if ($value === '') {
            return '';
        }

        if (in_array($field, ['sph', 'cyl', 'axis', 'add', 'bc', 'dia'], true)) {
            return (string) OpticalRanges::format($value, $field);
        }

        // A "|" typed into a value must not read as the next value.
        return str_replace(['\\', '|'], ['\\\\', '\\|'], mb_strtolower($value));
    }
}
