<?php

declare(strict_types=1);

use App\Modules\Auth\Data\Permissions;
use App\Modules\Auth\Models\Role;
use App\Modules\Catalog\Enums\Coating;
use App\Modules\Catalog\Enums\ProductKind;
use App\Modules\Catalog\Enums\StockMode;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Shared\Documents\DocumentNumber;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Database\UniqueConstraintViolationException;

/** @param array<string, mixed> $attributes */
function catalogProduct(array $attributes = []): Product
{
    static $n = 0;
    $n++;

    return Product::query()->create([
        'kind' => ProductKind::Frame, 'name' => 'Model', 'code' => DocumentNumber::product(2027, $n), 'price' => '500',
        ...$attributes,
    ]);
}

/** @param array<string, mixed> $attributes */
function catalogVariant(Product $product, array $attributes = []): ProductVariant
{
    static $n = 0;
    $n++;

    return $product->variants()->create(['sku' => DocumentNumber::variant($n), 'signature' => "s{$n}", ...$attributes]);
}

it('keeps a spectacle lens that is ordered from the lab', function () {
    $product = catalogProduct([
        'kind' => ProductKind::SpectacleLens, 'stock_mode' => StockMode::Ordered, 'coatings' => [Coating::Ar->value, Coating::Uv->value],
    ])->refresh();

    expect($product->kind)->toBe(ProductKind::SpectacleLens)
        ->and($product->stock_mode)->toBe(StockMode::Ordered)
        ->and($product->isStocked())->toBeFalse()
        ->and($product->coatings)->toBe(['ar', 'uv']);
});

it('starts stocked, with VAT 14, unit EA, and money as strings', function () {
    $product = catalogProduct(['price' => '1250.5'])->refresh();

    expect($product->isStocked())->toBeTrue()
        ->and($product->only(['price', 'vat_rate', 'unit', 'archived_at', 'brand_id']))
        ->toBe(['price' => '1250.50', 'vat_rate' => '14.00', 'unit' => 'EA', 'archived_at' => null, 'brand_id' => null]);
});

it('keeps the folded form of product and brand names for searching', function () {
    $brand = Brand::query()->create(['name' => 'أَوبتيكا']);
    $product = catalogProduct(['name' => 'نظارة شمسيّة', 'brand_id' => $brand->id]);

    expect($brand->refresh()->name_search)->toBe('اوبتيكا')
        ->and($product->refresh()->name_search)->toBe('نظاره شمسيه')
        ->and($product->brand?->is($brand))->toBeTrue();
});

it('refuses a second brand that differs only in how Arabic is written', function () {
    Brand::query()->create(['name' => 'أوبتيكا']);
    Brand::query()->create(['name' => 'اوبتيكا']);
})->throws(UniqueConstraintViolationException::class);

it('refuses the same signature twice on one product, not on two', function () {
    [$one, $two] = [catalogProduct(), catalogProduct()];
    catalogVariant($one, ['signature' => 'c2|black|52|18|140']);
    catalogVariant($two, ['signature' => 'c2|black|52|18|140']);

    expect(fn () => catalogVariant($one, ['signature' => 'c2|black|52|18|140']))->toThrow(UniqueConstraintViolationException::class);
});

it('compares signatures exactly', function () {
    $product = catalogProduct();
    catalogVariant($product, ['signature' => 'rose']);
    catalogVariant($product, ['signature' => 'rosé']);

    expect($product->variants()->count())->toBe(2);
});

it('refuses a barcode twice in the shop, but lets many variants have none', function () {
    catalogVariant(catalogProduct(), ['barcode' => '2000000000015']);
    catalogVariant(catalogProduct());
    catalogVariant(catalogProduct());

    expect(fn () => catalogVariant(catalogProduct(), ['barcode' => '2000000000015']))->toThrow(UniqueConstraintViolationException::class);
});

it('takes the price and reorder point from the variant, else from the product', function () {
    $product = catalogProduct(['price' => '500', 'reorder_point' => 3]);

    $plain = catalogVariant($product)->refresh();
    $own = catalogVariant($product, ['price' => '620.5', 'reorder_point' => 0])->refresh();

    expect($plain->effectivePrice())->toBe('500.00')
        ->and($plain->effectiveReorderPoint())->toBe(3)
        ->and($own->effectivePrice())->toBe('620.50')
        ->and($own->effectiveReorderPoint())->toBe(0)
        ->and($own->product->is($product))->toBeTrue()
        ->and(catalogVariant(catalogProduct())->effectiveReorderPoint())->toBeNull();
});

it('names catalog records by short keys wherever a row stores a type', function () {
    expect(Relation::getMorphAlias(Brand::class))->toBe('brand')
        ->and(Relation::getMorphAlias(Product::class))->toBe('product')
        ->and(Relation::getMorphAlias(ProductVariant::class))->toBe('variant');
});

it('gives new shops inventory permissions by role', function () {
    $inventory = ['products.view', 'products.manage', 'stock.adjust', 'costs.view', 'stock.transfer'];
    $held = fn (string $slug): array => array_values(array_intersect(
        Role::query()->where('slug', $slug)->firstOrFail()->permissions, $inventory,
    ));

    expect(Permissions::GROUPS['inventory'])->toBe($inventory)
        ->and($held('storekeeper'))->toBe($inventory)
        ->and($held('cashier'))->toBe(['products.view'])
        ->and($held('optometrist'))->toBe(['products.view'])
        ->and($held('lab_technician'))->toBe(['products.view']);
});

it('keeps a signature of 255 characters', function () {
    $signature = str_repeat('ص', 255);

    expect(catalogVariant(catalogProduct(), ['signature' => $signature])->refresh()->signature)->toBe($signature);
});
