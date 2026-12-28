<?php

declare(strict_types=1);

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use Illuminate\Testing\TestResponse;

beforeEach(function () {
    $this->actingAs(variantReader(), 'sanctum');
    $this->brand = Brand::query()->create(['name' => 'Ray-Ban']);
    $this->product = Product::query()->create([
        'kind' => 'frame', 'code' => 'P-2027-000001', 'name' => 'RB 5154', 'price' => '500', 'brand_id' => $this->brand->id,
    ]);
});

/** @param  list<string>  $permissions */
function variantReader(array $permissions = ['products.view']): User
{
    return User::factory()->create(['role_id' => Role::factory()->create(['permissions' => $permissions])->id]);
}

function listedVariant(Product $product, string $sku, ?string $price = null): ProductVariant
{
    return $product->variants()->create(['sku' => $sku, 'signature' => $sku, 'color_name' => 'Black', 'price' => $price]);
}

function listVariants(string $ids): TestResponse
{
    return test()->getJson(test()->tenantUrl('/api/variants?ids='.$ids));
}

it('answers the variants asked for, in that order, each with its product', function () {
    $first = listedVariant($this->product, 'V-0000001');
    $second = listedVariant($this->product, 'V-0000002', '750');
    $second->update(['archived_at' => now()]);

    $response = listVariants("{$second->id},01ARZ3NDEKTSV4RRFFQ69G5FAV,{$first->id},{$second->id},nonsense")->assertOk();

    $response->assertJsonCount(2, 'data')
        ->assertJsonPath('data.0.id', $second->id)
        ->assertJsonPath('data.0.price', '750.00')
        ->assertJsonPath('data.1.id', $first->id)
        ->assertJsonPath('data.1.price', '500.00')
        ->assertJsonPath('data.1.label', 'Black')
        ->assertJsonPath('data.1.product', [
            'id' => $this->product->id, 'name' => 'RB 5154', 'kind' => 'frame', 'archived_at' => null,
            'brand' => ['id' => $this->brand->id, 'name' => 'Ray-Ban'],
        ]);
    expect($response->json('data.0.archived_at'))->not->toBeNull()
        ->and($response->json('data.0'))->not->toHaveKey('quantity_here');
});

it('says when the product is archived', function () {
    $variant = listedVariant($this->product, 'V-0000001');
    $this->product->update(['archived_at' => now()]);

    expect(listVariants($variant->id)->assertOk()->json('data.0.product.archived_at'))->not->toBeNull();
});

it('takes at most 200 ids, and needs some', function () {
    listVariants(implode(',', array_fill(0, 201, '01ARZ3NDEKTSV4RRFFQ69G5FAV')))
        ->assertUnprocessable()->assertJsonPath('errors.ids.0.code', 'max');
    listVariants('')->assertUnprocessable()->assertJsonPath('errors.ids.0.code', 'required');
});

it('needs products.view', function () {
    $this->actingAs(variantReader(['customers.view']), 'sanctum');

    listVariants('01ARZ3NDEKTSV4RRFFQ69G5FAV')->assertForbidden();
});
