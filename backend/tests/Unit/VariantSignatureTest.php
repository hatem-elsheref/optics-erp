<?php

declare(strict_types=1);

use App\Modules\Catalog\Enums\ProductKind;
use App\Modules\Catalog\Support\VariantSignature;

it('joins a frame\'s attributes in order, trimmed and lowercase', function (ProductKind $kind) {
    expect(VariantSignature::for($kind, [
        'temple' => 140, 'color_code' => ' C2 ', 'color_name' => 'Black', 'eye_size' => 52, 'bridge' => '18', 'sph' => '1.00',
    ]))->toBe('c2|black|52|18|140');
})->with([ProductKind::Frame, ProductKind::Sunglasses]);

it('writes powers with fixed decimals', function () {
    $signature = fn (mixed $sph): string => VariantSignature::for(ProductKind::ContactLens, [
        'sph' => $sph, 'cyl' => null, 'axis' => null, 'add' => null, 'bc' => '8.6', 'dia' => 14.2,
    ]);

    expect($signature('-2.5'))->toBe($signature('-2.50'))
        ->and($signature(-2.5))->toBe('-2.50||||8.60|14.2')
        ->and($signature('-2.50'))->not->toBe($signature('2.50'));
});

it('tells a lens with a cylinder from one without', function () {
    $signature = fn (array $line): string => VariantSignature::for(ProductKind::SpectacleLens, ['sph' => '-1.00', ...$line]);

    expect($signature(['cyl' => null, 'axis' => null]))->toBe('-1.00|||')
        ->and($signature(['cyl' => '-0.50', 'axis' => 90]))->toBe('-1.00|-0.50|90|')
        // A missing key, null and a blank field are the same.
        ->and($signature(['cyl' => '']))->toBe($signature([]));
});

it('uses the size label of solutions and accessories', function (ProductKind $kind) {
    expect(VariantSignature::for($kind, ['variant_label' => ' 360 ML ']))->toBe('360 ml')
        ->and(VariantSignature::for($kind, []))->toBe('');
})->with([ProductKind::Solution, ProductKind::Accessory]);

it('keeps a separator inside a value apart from the separator between values', function () {
    $signature = fn (string $code, string $name): string => VariantSignature::for(
        ProductKind::Frame, ['color_code' => $code, 'color_name' => $name],
    );

    expect($signature('a|b', 'c'))->not->toBe($signature('a', 'b|c'));
});
