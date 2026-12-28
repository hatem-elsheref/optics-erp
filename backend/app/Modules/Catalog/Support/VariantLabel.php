<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Support;

use App\Modules\Catalog\Enums\ProductKind;
use App\Modules\Catalog\Models\ProductVariant;
use App\Shared\Optics\OpticalRanges;

/**
 * A variant as a person names it: `Black C2 52□18-140`, `-2.00 / -0.50 × 90`, `360 ml`. Minus signs are ASCII; the
 * client sets them. Null when nothing tells it apart, as for a default variant.
 */
final class VariantLabel
{
    public static function for(ProductKind $kind, ProductVariant $variant): ?string
    {
        $label = match ($kind) {
            ProductKind::Frame, ProductKind::Sunglasses => self::frame($variant),
            ProductKind::SpectacleLens, ProductKind::ContactLens => self::lens($variant),
            ProductKind::Solution, ProductKind::Accessory => (string) $variant->variant_label,
        };

        return $label === '' ? null : $label;
    }

    private static function frame(ProductVariant $variant): string
    {
        $size = (string) $variant->eye_size;
        $size .= $variant->bridge === null ? '' : '□'.$variant->bridge;
        $size .= $variant->temple === null ? '' : '-'.$variant->temple;

        return implode(' ', array_filter([$variant->color_name, $variant->color_code, $size], fn (?string $part) => (string) $part !== ''));
    }

    private static function lens(ProductVariant $variant): string
    {
        $power = [];

        if ($variant->sph !== null) {
            $power[] = self::signed($variant->sph, 'sph');
        }

        if ($variant->cyl !== null) {
            $power[] = self::signed($variant->cyl, 'cyl').($variant->axis === null ? '' : ' × '.$variant->axis);
        }

        return implode(' ', array_filter([
            implode(' / ', $power),
            $variant->add === null ? '' : 'Add '.self::signed($variant->add, 'add'),
            $variant->bc === null ? '' : 'BC '.OpticalRanges::format($variant->bc, 'bc'),
            $variant->dia === null ? '' : 'DIA '.OpticalRanges::format($variant->dia, 'dia'),
        ], fn (string $part) => $part !== ''));
    }

    private static function signed(string $value, string $field): string
    {
        $value = (string) OpticalRanges::format($value, $field);

        return str_starts_with($value, '-') || trim($value, '0.') === '' ? $value : '+'.$value;
    }
}
