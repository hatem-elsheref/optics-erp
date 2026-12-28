<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Catalog\Support\StockTable;
use App\Shared\Documents\Ean13;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Testing\TestResponse;

beforeEach(function () {
    $this->branch = Branch::factory()->create(['code' => 'MAADI']);
    $this->actingAs(barcodeClerk(), 'sanctum');
    $this->brand = Brand::query()->create(['name' => 'Ray-Ban']);
    $this->product = Product::query()->create([
        'kind' => 'frame', 'code' => 'P-2027-000001', 'name' => 'RB 5154', 'price' => '500', 'brand_id' => $this->brand->id,
    ]);
});

/** @param  list<string>  $permissions */
function barcodeClerk(array $permissions = ['products.view', 'products.manage']): User
{
    $user = User::factory()->create(['role_id' => Role::factory()->create(['permissions' => $permissions])->id]);
    $user->branches()->attach(test()->branch->id);

    return $user;
}

function barcodeVariant(Product $product, string $sku, ?string $barcode = null): ProductVariant
{
    return $product->variants()->create([
        'sku' => $sku, 'signature' => $sku, 'color_name' => 'Black', 'eye_size' => 52, 'barcode' => $barcode,
        'barcode_source' => $barcode === null ? null : 'supplier',
    ]);
}

function lookUp(string $barcode): TestResponse
{
    return test()->withHeader('X-Branch-Id', test()->branch->id)
        ->getJson(test()->tenantUrl('/api/variants/lookup?barcode='.rawurlencode($barcode)));
}

/** @param  array<string, mixed>  $data */
function generateBarcodes(array $data = []): TestResponse
{
    return test()->withHeader('X-Branch-Id', test()->branch->id)->postJson(test()->tenantUrl('/api/variants/barcodes'), $data);
}

it('finds a variant however its barcode is typed', function (string $typed) {
    $variant = barcodeVariant($this->product, 'V-0000001', '0012345678905');
    $this->actingAs(barcodeClerk(['products.view']), 'sanctum');

    lookUp($typed)->assertOk()
        ->assertJsonPath('data.id', $variant->id)
        ->assertJsonPath('data.sku', 'V-0000001')
        ->assertJsonPath('data.barcode', '0012345678905')
        ->assertJsonPath('data.label', 'Black 52')
        ->assertJsonPath('data.price', '500.00')
        ->assertJsonPath('data.product', [
            'id' => $this->product->id, 'name' => 'RB 5154', 'kind' => 'frame',
            'brand' => ['id' => $this->brand->id, 'name' => 'Ray-Ban'],
        ])
        ->assertJsonPath('data.quantity_here', 0);
})->with(['012345678905', '0012345678905', '٠١٢٣٤٥٦٧٨٩٠٥', '0-12345-67890 5']);

it('answers 404 for an unknown or unreadable barcode', function (string $typed) {
    barcodeVariant($this->product, 'V-0000001', '12345678');

    lookUp($typed)->assertNotFound()->assertJsonPath('errors.resource.0.code', 'not_found');
})->with(['4006381333931', 'AB12345678CD', '123']);

it('needs a barcode and products.view', function () {
    lookUp('')->assertUnprocessable()->assertJsonPath('errors.barcode.0.code', 'required');

    $this->actingAs(barcodeClerk(['customers.view']), 'sanctum');
    lookUp('12345678')->assertForbidden();
});

it('shows what the current branch holds', function () {
    $variant = barcodeVariant($this->product, 'V-0000001', '12345678');
    // Shadows the real table if there is one, so the test stands on either schema.
    Schema::create('stock_levels', function (Blueprint $table): void {
        $table->temporary();
        $table->ulid('branch_id');
        $table->ulid('variant_id');
        $table->unsignedInteger('quantity');
        $table->unsignedInteger('reorder_point')->nullable();
    });
    DB::table('stock_levels')->insert([
        ['branch_id' => $this->branch->id, 'variant_id' => $variant->id, 'quantity' => 4],
        ['branch_id' => Branch::factory()->create(['code' => 'OTHER'])->id, 'variant_id' => $variant->id, 'quantity' => 9],
    ]);
    $this->partialMock(StockTable::class)->shouldReceive('exists')->andReturnTrue();

    lookUp('12345678')->assertOk()->assertJsonPath('data.quantity_here', 4);
});

it('generates barcodes only for variants without one', function () {
    $kept = barcodeVariant($this->product, 'V-1', '96385074');
    $empty = barcodeVariant($this->product, 'V-2');
    $other = Product::query()->create(['kind' => 'frame', 'code' => 'P-2027-000002', 'name' => 'Other', 'price' => '1']);
    $elsewhere = barcodeVariant($other, 'V-3');
    $archived = barcodeVariant($this->product, 'V-4');
    $archived->update(['archived_at' => now()]);

    generateBarcodes(['product_id' => $this->product->id])->assertOk()->assertJsonPath('meta.generated', 1);

    expect($kept->refresh()->barcode)->toBe('96385074')
        ->and(Ean13::isValid($empty->refresh()->barcode))->toBeTrue()
        ->and($empty->barcode_source->value)->toBe('generated')
        ->and($elsewhere->refresh()->barcode)->toBeNull()
        ->and($archived->refresh()->barcode)->toBeNull();
    $event = AuditEvent::query()->where('event', 'barcodes.generated')->sole();
    expect($event->data['count'])->toBe(1)->and($event->subject_type)->toBe('product');

    generateBarcodes()->assertOk()->assertJsonPath('meta.generated', 1);
    expect($elsewhere->refresh()->barcode)->not->toBeNull();

    generateBarcodes()->assertOk()->assertJsonPath('meta.generated', 0);
    expect(AuditEvent::query()->where('event', 'barcodes.generated')->count())->toBe(2);
});

it('refuses to generate for an archived or unknown product, or without products.manage', function () {
    generateBarcodes(['product_id' => '01JZZZZZZZZZZZZZZZZZZZZZZZ'])->assertUnprocessable()
        ->assertJsonPath('errors.product_id.0.code', 'exists');
    $this->product->update(['archived_at' => now()]);
    generateBarcodes(['product_id' => $this->product->id])->assertUnprocessable()
        ->assertJsonPath('errors.product_id.0.code', 'product_archived');

    $this->actingAs(barcodeClerk(['products.view']), 'sanctum');
    generateBarcodes()->assertForbidden();
});
