<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

beforeEach(function () {
    // 23:30 UTC on 31 December 2026 is already 2027 in Cairo.
    $this->travelTo(CarbonImmutable::parse('2026-12-31 23:30:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI']);
});

/** @param  list<string>  $permissions */
function catalogClerk(array $permissions = ['products.view', 'products.manage']): User
{
    $user = User::factory()->create([
        'role_id' => Role::factory()->create(['permissions' => $permissions])->id,
        'locale' => 'en',
    ]);
    $user->branches()->attach(test()->branch->id);

    return $user;
}

/** @param  array<string, mixed>  $data */
function catalogWrite(string $method, string $path, array $data = []): TestResponse
{
    return test()->withHeader('X-Branch-Id', test()->branch->id)->json($method, test()->tenantUrl('/api'.$path), $data);
}

/** @param  array<string, mixed>  $data */
function createProduct(array $data = []): TestResponse
{
    return catalogWrite('POST', '/products', ['kind' => 'frame', 'name' => 'RB 5154', 'price' => '1250.00', ...$data]);
}

describe('brands', function () {
    it('adds and lists brands, searching however Arabic is written', function () {
        $this->actingAs(catalogClerk(), 'sanctum');

        catalogWrite('POST', '/brands', ['name' => 'أوبتيكا', 'kinds' => ['frame']])->assertCreated()
            ->assertJsonPath('data.name', 'أوبتيكا');
        catalogWrite('POST', '/brands', ['name' => 'Ray-Ban', 'kinds' => ['frame']])->assertCreated();

        $this->getJson($this->tenantUrl('/api/brands'))->assertOk()->assertJsonCount(2, 'data');
        $this->getJson($this->tenantUrl('/api/brands?q=اوبتيكا'))->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'أوبتيكا');

        expect(AuditEvent::query()->where('event', 'brand.created')->count())->toBe(2)
            ->and(AuditEvent::query()->where('event', 'brand.created')->first()->subject_type)->toBe('brand');
    });

    it('refuses a name that only differs in how it is written', function (string $second) {
        $this->actingAs(catalogClerk(), 'sanctum');
        catalogWrite('POST', '/brands', ['name' => 'أوبتيكا', 'kinds' => ['frame']])->assertCreated();

        catalogWrite('POST', '/brands', ['name' => $second, 'kinds' => ['frame']])->assertUnprocessable()
            ->assertJsonPath('errors.name.0.code', 'unique');
    })->with(['أوبتيكا', 'اوبتيكا', 'أُوبتيكا']);

    it('needs a name with letters in it', function (string $name) {
        $this->actingAs(catalogClerk(), 'sanctum');

        catalogWrite('POST', '/brands', ['name' => $name, 'kinds' => ['frame']])->assertUnprocessable()
            ->assertJsonPath('errors.name.0.code', 'required');
    })->with(['', 'ــــ']);

    it('lets a viewer list but not add', function () {
        $this->actingAs(catalogClerk(['products.view']), 'sanctum');

        $this->getJson($this->tenantUrl('/api/brands'))->assertOk();
        catalogWrite('POST', '/brands', ['name' => 'X', 'kinds' => ['frame']])->assertForbidden();
    });
});

it('creates a frame numbered in the Cairo year and records it', function () {
    $this->actingAs(catalogClerk(), 'sanctum');
    $brand = Brand::query()->create(['name' => 'Ray-Ban']);
    DB::table('brand_kinds')->insert(['brand_id' => $brand->id, 'kind' => 'frame']);

    $response = createProduct([
        'brand_id' => $brand->id, 'material' => 'tr90', 'rim' => 'full', 'gender' => 'unisex', 'reorder_point' => 2,
        'description' => 'Classic',
    ])->assertCreated();

    $product = Product::query()->sole();
    $response->assertJsonPath('data.id', $product->id)
        ->assertJsonPath('data.code', 'P-2027-000001')
        ->assertJsonPath('data.kind', 'frame')
        ->assertJsonPath('data.brand', ['id' => $brand->id, 'name' => 'Ray-Ban'])
        ->assertJsonPath('data.material', 'tr90')
        ->assertJsonPath('data.rim', 'full')
        ->assertJsonPath('data.price', '1250.00')
        ->assertJsonPath('data.vat_rate', '14.00')
        ->assertJsonPath('data.unit', 'EA')
        ->assertJsonPath('data.stock_mode', 'stocked')
        ->assertJsonPath('data.archived_at', null)
        ->assertJsonPath('data.variants', []);

    $event = AuditEvent::query()->where('event', 'product.created')->sole();
    expect($event->subject_type)->toBe('product')
        ->and($event->branch_id)->toBe($this->branch->id)
        ->and($event->subject_label)->toBe('RB 5154')
        ->and($event->data['code'])->toBe('P-2027-000001')
        ->and($event->data['price'])->toBe('1250.00');

    createProduct(['name' => 'RB 2'])->assertCreated()->assertJsonPath('data.code', 'P-2027-000002');
});

it('gives a solution or accessory one default variant', function (string $kind) {
    $this->actingAs(catalogClerk(), 'sanctum');

    createProduct(['kind' => $kind, 'name' => 'Case', 'price' => '50'])->assertCreated()
        ->assertJsonCount(1, 'data.variants')
        ->assertJsonPath('data.variants.0.sku', 'V-0000001')
        ->assertJsonPath('data.variants.0.label', null)
        ->assertJsonPath('data.variants.0.variant_label', null)
        ->assertJsonPath('data.variants.0.barcode', null)
        ->assertJsonPath('data.variants.0.price', '50.00')
        ->assertJsonPath('data.variants.0.price_override', null);

    expect(AuditEvent::query()->where('event', 'variant.created')->count())->toBe(1);
})->with(['solution', 'accessory']);

it('keeps lens fields, and an ordered lens has no variants', function () {
    $this->actingAs(catalogClerk(), 'sanctum');

    createProduct([
        'kind' => 'spectacle_lens', 'stock_mode' => 'ordered', 'lens_design' => 'progressive', 'lens_index' => '1.60',
        'coatings' => ['ar', 'uv'],
    ])->assertCreated()
        ->assertJsonPath('data.stock_mode', 'ordered')
        ->assertJsonPath('data.lens_index', '1.60')
        ->assertJsonPath('data.coatings', ['ar', 'uv'])
        ->assertJsonPath('data.variants', []);

    createProduct(['kind' => 'contact_lens', 'replacement' => 'monthly', 'pack_size' => 6])->assertCreated()
        ->assertJsonPath('data.replacement', 'monthly')
        ->assertJsonPath('data.pack_size', 6);
});

it('validates the fields', function (array $input, string $field, string $code) {
    $this->actingAs(catalogClerk(), 'sanctum');

    // A field may hold dots ("coatings.0"), so it is read as a key, not a path.
    expect(createProduct($input)->assertUnprocessable()->json('errors')[$field][0]['code'])->toBe($code);

    expect(Product::query()->count())->toBe(0);
})->with([
    'no kind' => [['kind' => null], 'kind', 'required'],
    'unknown kind' => [['kind' => 'watch'], 'kind', 'in'],
    'no name' => [['name' => ''], 'name', 'required'],
    'long name' => [['name' => str_repeat('a', 121)], 'name', 'max'],
    'no price' => [['price' => null], 'price', 'required'],
    'three places' => [['price' => '12.345'], 'price', 'decimal'],
    'negative price' => [['price' => '-1'], 'price', 'min'],
    'huge price' => [['price' => '1000000000000'], 'price', 'max'],
    'vat over 100' => [['vat_rate' => '101'], 'vat_rate', 'max'],
    'unknown brand' => [['brand_id' => '01JZZZZZZZZZZZZZZZZZZZZZZZ'], 'brand_id', 'exists'],
    'lens index on a frame' => [['lens_index' => '1.50'], 'lens_index', 'prohibited'],
    'coatings on a frame' => [['coatings' => ['ar']], 'coatings', 'prohibited'],
    'pack size on a frame' => [['pack_size' => 6], 'pack_size', 'prohibited'],
    'rim on a lens' => [['kind' => 'spectacle_lens', 'rim' => 'full'], 'rim', 'prohibited'],
    'material on a solution' => [['kind' => 'solution', 'material' => 'tr90'], 'material', 'prohibited'],
    'ordered frame' => [['stock_mode' => 'ordered'], 'stock_mode', 'in'],
    'unknown coating' => [['kind' => 'spectacle_lens', 'coatings' => ['gold']], 'coatings.0', 'in'],
]);

it('changes only the fields sent and records what changed', function () {
    $this->actingAs(catalogClerk(), 'sanctum');
    $id = createProduct(['material' => 'tr90'])->json('data.id');

    catalogWrite('PATCH', "/products/{$id}", ['price' => '1300'])->assertOk()
        ->assertJsonPath('data.price', '1300.00')
        ->assertJsonPath('data.name', 'RB 5154')
        ->assertJsonPath('data.material', 'tr90');

    $event = AuditEvent::query()->where('event', 'product.updated')->sole();
    expect($event->data)->toEqual(['before' => ['price' => '1250.00'], 'after' => ['price' => '1300.00']]);

    catalogWrite('PATCH', "/products/{$id}", ['price' => '1300.00'])->assertOk();
    catalogWrite('PATCH', "/products/{$id}", ['lens_index' => '1.50'])->assertUnprocessable()
        ->assertJsonPath('errors.lens_index.0.code', 'prohibited');
    expect(AuditEvent::query()->where('event', 'product.updated')->count())->toBe(1);
});

it('changes the kind while there are no variants, dropping the old kind\'s fields', function () {
    $this->actingAs(catalogClerk(), 'sanctum');
    $id = createProduct(['material' => 'tr90', 'rim' => 'full'])->json('data.id');

    catalogWrite('PATCH', "/products/{$id}", ['kind' => 'spectacle_lens', 'stock_mode' => 'ordered', 'lens_index' => '1.50'])
        ->assertOk()->assertJsonPath('data.material', null)->assertJsonPath('data.rim', null)->assertJsonPath('data.stock_mode', 'ordered');

    catalogWrite('PATCH', "/products/{$id}", ['kind' => 'accessory'])->assertOk()
        ->assertJsonPath('data.stock_mode', 'stocked')
        ->assertJsonPath('data.lens_index', null)
        ->assertJsonCount(1, 'data.variants');
});

it('keeps the kind and stock once there are variants', function () {
    $this->actingAs(catalogClerk(), 'sanctum');
    $id = createProduct(['kind' => 'spectacle_lens'])->json('data.id');
    ProductVariant::query()->create(['product_id' => $id, 'sku' => 'V-9', 'signature' => '-1.00|||', 'sph' => '-1.00']);

    catalogWrite('PATCH', "/products/{$id}", ['kind' => 'frame'])->assertUnprocessable()
        ->assertJsonPath('errors.kind.0.code', 'prohibited');
    catalogWrite('PATCH', "/products/{$id}", ['stock_mode' => 'ordered'])->assertUnprocessable()
        ->assertJsonPath('errors.stock_mode.0.code', 'prohibited');
    catalogWrite('PATCH', "/products/{$id}", ['kind' => 'spectacle_lens', 'name' => 'Same kind'])->assertOk()
        ->assertJsonPath('data.variants.0.label', '-1.00')
        ->assertJsonPath('data.variants.0.sph', '-1.00');
});

it('shows variants with their labels and effective price', function () {
    $this->actingAs(catalogClerk(['products.view']), 'sanctum');
    $frame = Product::query()->create(['kind' => 'frame', 'code' => 'P-2027-000001', 'name' => 'F', 'price' => '500']);
    $frame->variants()->create([
        'sku' => 'V-0000001', 'signature' => 'a', 'color_name' => 'Black', 'color_code' => 'C2', 'eye_size' => 52,
        'bridge' => 18, 'temple' => 140, 'price' => '600', 'barcode' => '2000000000015', 'barcode_source' => 'generated',
    ]);
    $lens = Product::query()->create(['kind' => 'contact_lens', 'code' => 'P-2027-000002', 'name' => 'L', 'price' => '300']);
    $lens->variants()->create([
        'sku' => 'V-0000002', 'signature' => 'b', 'sph' => '-2', 'cyl' => '-0.5', 'axis' => 90, 'bc' => '8.6', 'dia' => '14.2',
    ]);

    $this->getJson($this->tenantUrl("/api/products/{$frame->id}"))->assertOk()
        ->assertJsonPath('data.variants.0.label', 'Black C2 52□18-140')
        ->assertJsonPath('data.variants.0.price', '600.00')
        ->assertJsonPath('data.variants.0.price_override', '600.00')
        ->assertJsonPath('data.variants.0.barcode_source', 'generated');
    $this->getJson($this->tenantUrl("/api/products/{$lens->id}"))->assertOk()
        ->assertJsonPath('data.variants.0.label', '-2.00 / -0.50 × 90 BC 8.60 DIA 14.2')
        ->assertJsonPath('data.variants.0.cyl', '-0.50')
        ->assertJsonPath('data.variants.0.bc', '8.60')
        ->assertJsonPath('data.variants.0.price', '300.00');
});

it('archives and restores, hiding the archived unless asked', function () {
    $this->actingAs(catalogClerk(), 'sanctum');
    $id = createProduct()->json('data.id');

    catalogWrite('POST', "/products/{$id}/archive")->assertOk()->assertJsonPath('data.archived_at', now()->toIso8601String());
    catalogWrite('POST', "/products/{$id}/archive")->assertOk();
    $this->getJson($this->tenantUrl('/api/products'))->assertOk()->assertJsonCount(0, 'data');
    $this->getJson($this->tenantUrl('/api/products?archived=1'))->assertOk()->assertJsonCount(1, 'data');

    catalogWrite('POST', "/products/{$id}/restore")->assertOk()->assertJsonPath('data.archived_at', null);
    $this->getJson($this->tenantUrl('/api/products'))->assertOk()->assertJsonCount(1, 'data');

    expect(AuditEvent::query()->whereIn('event', ['product.archived', 'product.restored'])->orderBy('id')->pluck('event')->all())
        ->toBe(['product.archived', 'product.restored']);
});

it('lets a cashier read but not write', function () {
    $this->actingAs(catalogClerk(), 'sanctum');
    $id = createProduct()->json('data.id');
    $this->actingAs(catalogClerk(['products.view']), 'sanctum');

    $this->getJson($this->tenantUrl('/api/products'))->assertOk()->assertJsonCount(1, 'data');
    $this->getJson($this->tenantUrl("/api/products/{$id}"))->assertOk();
    createProduct()->assertForbidden();
    catalogWrite('PATCH', "/products/{$id}", ['name' => 'X'])->assertForbidden();
    catalogWrite('POST', "/products/{$id}/archive")->assertForbidden();
    catalogWrite('POST', "/products/{$id}/restore")->assertForbidden();
});

it('refuses those without products.view', function () {
    $this->actingAs(catalogClerk(['customers.view']), 'sanctum');

    $this->getJson($this->tenantUrl('/api/products'))->assertForbidden();
    $this->getJson($this->tenantUrl('/api/brands'))->assertForbidden();
});

it('needs the active branch for writes', function () {
    $this->actingAs(catalogClerk(), 'sanctum');

    $this->postJson($this->tenantUrl('/api/products'), ['kind' => 'frame', 'name' => 'X', 'price' => '1'])
        ->assertUnprocessable()->assertJsonPath('errors.branch.0.code', 'branch_required');
    $this->postJson($this->tenantUrl('/api/brands'), ['name' => 'X', 'kinds' => ['frame']])
        ->assertUnprocessable()->assertJsonPath('errors.branch.0.code', 'branch_required');
});
