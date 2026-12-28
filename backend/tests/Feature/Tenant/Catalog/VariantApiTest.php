<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Catalog\Actions\UpdateProduct;
use App\Modules\Catalog\Data\ProductData;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Catalog\Resources\VariantResource;
use App\Shared\Documents\Ean13;
use App\Shared\Http\ApiError;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

beforeEach(function () {
    $this->branch = Branch::factory()->create(['code' => 'MAADI']);
    $this->actingAs(variantClerk(), 'sanctum');
});

/** @param  list<string>  $permissions */
function variantClerk(array $permissions = ['products.view', 'products.manage']): User
{
    $user = User::factory()->create(['role_id' => Role::factory()->create(['permissions' => $permissions])->id]);
    $user->branches()->attach(test()->branch->id);

    return $user;
}

/** @param  array<string, mixed>  $data */
function variantWrite(string $method, string $path, array $data = []): TestResponse
{
    return test()->withHeader('X-Branch-Id', test()->branch->id)->json($method, test()->tenantUrl('/api'.$path), $data);
}

/** @param  array<string, mixed>  $data */
function newProductId(array $data = []): string
{
    return variantWrite('POST', '/products', ['kind' => 'frame', 'name' => 'RB 5154', 'price' => '500', ...$data])
        ->assertCreated()->json('data.id');
}

/**
 * @param  array<string, mixed>  $body
 */
function addVariants(string $productId, array $body): TestResponse
{
    return variantWrite('POST', "/products/{$productId}/variants", $body);
}

/** @return array<string, string> */
function gridSpec(): array
{
    return ['sph_from' => '-1.00', 'sph_to' => '+1.00', 'cyl_from' => '0', 'cyl_to' => '-0.50', 'axis' => '180'];
}

describe('adding frame variants', function () {
    it('creates two colours in two sizes, generating the missing barcodes', function () {
        $id = newProductId();
        $black = ['color_name' => 'Black', 'color_code' => 'C2', 'bridge' => 18, 'temple' => 140];
        $gold = ['color_name' => 'Gold', 'color_code' => 'C3', 'bridge' => 18, 'temple' => 140];

        $response = addVariants($id, ['variants' => [
            [...$black, 'eye_size' => 52, 'barcode' => '012345678905', 'price' => '600', 'reorder_point' => 3],
            [...$black, 'eye_size' => 54],
            [...$gold, 'eye_size' => 52],
            [...$gold, 'eye_size' => 54],
        ]])->assertCreated()->assertJsonPath('meta', ['created' => 4, 'skipped' => 0])
            ->assertJsonCount(4, 'data')
            ->assertJsonPath('data.0.label', 'Black C2 52□18-140')
            ->assertJsonPath('data.0.barcode', '0012345678905')
            ->assertJsonPath('data.0.barcode_source', 'supplier')
            ->assertJsonPath('data.0.price', '600.00')
            ->assertJsonPath('data.0.reorder_point', 3)
            ->assertJsonPath('data.1.price', '500.00')
            ->assertJsonPath('data.1.price_override', null);

        foreach (array_slice($response->json('data'), 1) as $variant) {
            expect($variant['barcode_source'])->toBe('generated')
                ->and($variant['barcode'])->toStartWith('2')
                ->and(Ean13::isValid($variant['barcode']))->toBeTrue();
        }

        expect(array_unique(array_column($response->json('data'), 'sku')))->toHaveCount(4)
            ->and(AuditEvent::query()->where('event', 'variants.generated')->sole()->data['count'])->toBe(4)
            ->and(AuditEvent::query()->where('event', 'variant.created')->count())->toBe(0)
            ->and(AuditEvent::query()->where('event', 'barcodes.generated')->count())->toBe(0);
    });

    it('refuses a repeated colour and size, creating nothing', function () {
        $id = newProductId();
        $variant = ['color_code' => 'C2', 'eye_size' => 52];

        addVariants($id, ['variants' => [$variant, ['color_code' => ' c2 ', 'eye_size' => '52']]])->assertUnprocessable()
            ->assertJsonPath('errors', fn (array $errors) => $errors['variants.1'][0]['code'] === 'variant_duplicate');
        expect(ProductVariant::query()->count())->toBe(0);

        addVariants($id, ['variants' => [$variant]])->assertCreated();
        addVariants($id, ['variants' => [$variant]])->assertUnprocessable();
        expect(ProductVariant::query()->count())->toBe(1);
    });

    it('refuses a barcode already used, in the shop or in the same request', function () {
        $id = newProductId();
        addVariants($id, ['variants' => [['color_code' => 'C1', 'barcode' => '4006381333931']]])->assertCreated();

        $errors = addVariants($id, ['variants' => [
            ['color_code' => 'C2'], ['color_code' => 'C3', 'barcode' => '400-6381-333931'],
        ]])->assertUnprocessable()->json('errors');
        expect($errors['variants.1.barcode'][0]['code'])->toBe('barcode_taken');

        $errors = addVariants($id, ['variants' => [
            ['color_code' => 'C4', 'barcode' => '96385074'], ['color_code' => 'C5', 'barcode' => '96385074'],
        ]])->assertUnprocessable()->json('errors');
        expect($errors['variants.1.barcode'][0]['code'])->toBe('barcode_taken')
            ->and(ProductVariant::query()->count())->toBe(1);
    });

    it('skips a generated number a supplier barcode already holds', function () {
        $id = newProductId();

        $response = addVariants($id, ['variants' => [
            ['color_code' => 'C1'], ['color_code' => 'C2', 'barcode' => Ean13::fromSequence(1)],
        ]])->assertCreated();

        expect($response->json('data.0.barcode'))->toBe(Ean13::fromSequence(2))
            ->and($response->json('data.1.barcode'))->toBe(Ean13::fromSequence(1));
    });

    it('validates each variant', function (array $variant, string $field, string $code) {
        $id = newProductId();

        $errors = addVariants($id, ['variants' => [$variant]])->assertUnprocessable()->json('errors');

        expect($errors["variants.0.{$field}"][0]['code'])->toBe($code);
    })->with([
        'nothing to tell it apart' => [['price' => '1'], 'color_name', 'required_without_all'],
        'a lens power' => [['color_code' => 'C1', 'sph' => '1.00'], 'sph', 'prohibited'],
        'a size label' => [['color_code' => 'C1', 'variant_label' => 'x'], 'variant_label', 'prohibited'],
        'letters in the barcode' => [['color_code' => 'C1', 'barcode' => 'AB12345678CD'], 'barcode', 'invalid'],
        'negative price' => [['color_code' => 'C1', 'price' => '-1'], 'price', 'min'],
        'huge size' => [['eye_size' => 1000], 'eye_size', 'between'],
    ]);

    it('takes variants or a grid, and a grid only for lenses', function () {
        $id = newProductId();

        addVariants($id, [])->assertUnprocessable()->assertJsonPath('errors.variants.0.code', 'required_without');
        addVariants($id, ['grid' => gridSpec()])->assertUnprocessable()->assertJsonPath('errors.grid.0.code', 'prohibited');
    });
});

describe('lenses', function () {
    it('generates a grid once, skipping what is there the second time', function () {
        $id = newProductId(['kind' => 'spectacle_lens']);

        $response = addVariants($id, ['grid' => gridSpec()])->assertCreated()
            ->assertJsonPath('meta', ['created' => 27, 'skipped' => 0])->assertJsonCount(27, 'data');
        expect(array_column($response->json('data'), 'label'))->toContain('-1.00 / -0.50 × 180', '0.00', '+1.00');

        addVariants($id, ['grid' => gridSpec()])->assertCreated()
            ->assertJsonPath('meta', ['created' => 0, 'skipped' => 27])->assertJsonCount(0, 'data');

        $event = AuditEvent::query()->where('event', 'variants.generated')->sole();
        expect($event->subject_type)->toBe('product')
            ->and($event->data['count'])->toBe(27)
            ->and(AuditEvent::query()->where('event', 'variant.created')->count())->toBe(0)
            ->and(ProductVariant::query()->count())->toBe(27);
    });

    it('refuses more than a thousand new variants, creating nothing', function () {
        $id = newProductId(['kind' => 'spectacle_lens']);

        // 143 spheres × 7 cylinders = 1001.
        addVariants($id, ['grid' => [
            'sph_from' => '-30.00', 'sph_to' => '5.50', 'cyl_from' => '0', 'cyl_to' => '-1.50', 'axis' => 90,
        ]])->assertUnprocessable()->assertJsonPath('errors.grid.0.code', 'grid_too_large')
            ->assertJsonPath('errors.grid.0.params.max', 1000);

        addVariants($id, ['variants' => array_fill(0, 1001, ['sph' => '1.00'])])->assertUnprocessable()
            ->assertJsonPath('errors.variants.0.code', 'grid_too_large')
            ->assertJsonPath('errors.variants.0.params.max', 1000);
        expect(ProductVariant::query()->count())->toBe(0);
    });

    it('adds a thousand in a handful of queries', function () {
        $id = newProductId(['kind' => 'spectacle_lens']);
        // A number already on somebody's shelf, in the middle of the block.
        $other = newProductId(['name' => 'Frame']);
        addVariants($other, ['variants' => [['color_code' => 'C1', 'barcode' => Ean13::fromSequence(500)]]])->assertCreated();

        DB::enableQueryLog();
        DB::flushQueryLog();
        // 200 spheres × 5 cylinders.
        $response = addVariants($id, ['grid' => [
            'sph_from' => '-30.00', 'sph_to' => '19.75', 'cyl_from' => '0', 'cyl_to' => '-1.00', 'axis' => 90,
        ]])->assertCreated()->assertJsonPath('meta', ['created' => 1000, 'skipped' => 0]);
        $queries = count(DB::getQueryLog());
        DB::disableQueryLog();

        expect($queries)->toBeLessThan(50);

        $rows = ProductVariant::query()->where('product_id', $id)->get();
        expect($rows)->toHaveCount(1000)
            ->and($rows->pluck('sku')->unique())->toHaveCount(1000)
            ->and($rows->pluck('barcode')->unique())->toHaveCount(1000)
            ->and($rows->pluck('barcode'))->not->toContain(Ean13::fromSequence(500))
            ->and($rows->every(fn (ProductVariant $v) => Ean13::isValid($v->barcode)))->toBeTrue()
            ->and($rows->pluck('barcode_source.value')->unique()->all())->toBe(['generated'])
            ->and($rows->every(fn (ProductVariant $v) => $v->created_at !== null))->toBeTrue()
            ->and($response->json('data.0.sph'))->toBe('-30.00')
            ->and($response->json('data.0.price'))->toBe('500.00')
            ->and(AuditEvent::query()->where('event', 'variants.generated')->where('subject_id', $id)->count())->toBe(1);
    });

    it('needs an axis only when the grid has a cylinder', function () {
        $id = newProductId(['kind' => 'contact_lens']);
        $spheres = ['sph_from' => '-0.25', 'sph_to' => '0', 'bc' => '8.6', 'dia' => '14.2'];

        $errors = addVariants($id, ['grid' => [...$spheres, 'cyl_from' => '-0.50', 'cyl_to' => '-0.50']])
            ->assertUnprocessable()->json('errors');
        expect($errors['grid.axis'][0]['code'])->toBe('required_with');

        addVariants($id, ['grid' => [...$spheres, 'cyl_from' => '0', 'cyl_to' => '0']])->assertCreated()
            ->assertJsonPath('meta.created', 2)
            ->assertJsonPath('data.0.label', '-0.25 BC 8.60 DIA 14.2')
            ->assertJsonPath('data.0.cyl', null)
            ->assertJsonPath('data.0.bc', '8.60')
            ->assertJsonPath('data.0.dia', '14.2');
    });

    it('adds one lens with fixed decimals and checks its powers', function () {
        $id = newProductId(['kind' => 'spectacle_lens']);

        addVariants($id, ['variants' => [['sph' => -1.5, 'cyl' => '-0.5', 'axis' => '90', 'add' => 2]]])->assertCreated()
            ->assertJsonPath('data.0.sph', '-1.50')
            ->assertJsonPath('data.0.cyl', '-0.50')
            ->assertJsonPath('data.0.axis', 90)
            ->assertJsonPath('data.0.add', '2.00');

        foreach ([
            [['cyl' => '-0.50', 'axis' => 1], 'sph', 'required'],
            [['sph' => '0.10'], 'sph', 'multiple_of'],
            [['sph' => '31'], 'sph', 'between'],
            [['sph' => '1', 'cyl' => '0', 'axis' => 1], 'cyl', 'not_zero'],
            [['sph' => '1', 'cyl' => '1'], 'axis', 'required_with'],
            [['sph' => '1', 'axis' => 1], 'axis', 'prohibited'],
            [['sph' => '1', 'bc' => '8.6'], 'bc', 'prohibited'],
        ] as [$variant, $field, $code]) {
            $errors = addVariants($id, ['variants' => [$variant]])->assertUnprocessable()->json('errors');
            expect($errors["variants.0.{$field}"][0]['code'])->toBe($code);
        }
    });

    it('writes powers with fixed decimals on a model that was not read back', function () {
        $product = Product::query()->create(['kind' => 'contact_lens', 'code' => 'P-1', 'name' => 'L', 'price' => '1']);
        $variant = $product->variants()->create([
            'sku' => 'V-1', 'signature' => 'x', 'sph' => -2, 'cyl' => '-0.5', 'axis' => '90', 'add' => 1, 'bc' => 8.6, 'dia' => 14,
        ]);
        $variant->setRelation('product', $product);

        expect((new VariantResource($variant))->resolve(request()))->toMatchArray([
            'sph' => '-2.00', 'cyl' => '-0.50', 'axis' => 90, 'add' => '1.00', 'bc' => '8.60', 'dia' => '14.0', 'price' => '1.00',
        ]);
    });
});

it('adds sized variants beside a solution\'s default one', function () {
    $id = newProductId(['kind' => 'solution', 'name' => 'Renu']);

    addVariants($id, ['variants' => [['variant_label' => '360 ml']]])->assertCreated()->assertJsonPath('data.0.label', '360 ml');
    $errors = addVariants($id, ['variants' => [['variant_label' => null]]])->assertUnprocessable()->json('errors');
    expect($errors['variants.0.variant_label'][0]['code'])->toBe('required');
});

it('refuses variants for an ordered lens or an archived product', function () {
    $ordered = newProductId(['kind' => 'spectacle_lens', 'stock_mode' => 'ordered']);
    addVariants($ordered, ['grid' => gridSpec()])->assertUnprocessable()
        ->assertJsonPath('errors.product.0.code', 'product_ordered_no_stock');

    $archived = newProductId();
    variantWrite('POST', "/products/{$archived}/archive")->assertOk();
    addVariants($archived, ['variants' => [['color_code' => 'C1']]])->assertUnprocessable()
        ->assertJsonPath('errors.product.0.code', 'product_archived');

    expect(ProductVariant::query()->count())->toBe(0);
});

it('keeps the kind of a solution that has only its default variant', function () {
    $id = newProductId(['kind' => 'solution']);

    variantWrite('PATCH', "/products/{$id}", ['kind' => 'accessory'])->assertUnprocessable()
        ->assertJsonPath('errors.kind.0.code', 'prohibited');
});

describe('fields of another kind', function () {
    it('stores none of them, and records no change for them', function () {
        $id = newProductId(['coatings' => []]);
        expect(Product::query()->sole()->coatings)->toBeNull();

        variantWrite('PATCH', "/products/{$id}", ['coatings' => []])->assertOk()->assertJsonPath('data.coatings', null);
        expect(AuditEvent::query()->where('event', 'product.updated')->count())->toBe(0);
    });

    it('checks them and the stock mode against the row as locked', function (array $values, string $field, string $code) {
        $product = Product::query()->findOrFail(newProductId(['kind' => 'spectacle_lens']));
        // Somebody else changed the kind after this request was validated.
        Product::query()->whereKey($product->id)->update(['kind' => 'frame']);

        try {
            app(UpdateProduct::class)->handle($product, new ProductData($values));
            $this->fail('accepted');
        } catch (ApiError $e) {
            expect([$e->field, $e->errorCode])->toBe([$field, $code]);
        }
    })->with([
        'a lens field' => [['coatings' => ['ar']], 'coatings', 'prohibited'],
        'ordered' => [['stock_mode' => 'ordered'], 'stock_mode', 'in'],
    ]);
});

it('renames a size label, keeping it apart from the others', function () {
    $id = newProductId(['kind' => 'solution', 'name' => 'Renu']);
    [$small, $large] = array_column(
        addVariants($id, ['variants' => [['variant_label' => '120 ml'], ['variant_label' => '36 ml']]])->json('data'), 'id',
    );

    variantWrite('PATCH', "/variants/{$large}", ['variant_label' => '360 ml'])->assertOk()
        ->assertJsonPath('data.label', '360 ml')->assertJsonPath('data.variant_label', '360 ml');
    expect(AuditEvent::query()->where('event', 'variant.updated')->sole()->data['after'])->toBe(['variant_label' => '360 ml']);

    variantWrite('PATCH', "/variants/{$large}", ['variant_label' => ' 120 ML '])->assertUnprocessable()
        ->assertJsonPath('errors.variant.0.code', 'variant_duplicate');
    // Without a label it would be the default variant over again.
    variantWrite('PATCH', "/variants/{$small}", ['variant_label' => null])->assertUnprocessable()
        ->assertJsonPath('errors.variant.0.code', 'variant_duplicate');
    variantWrite('PATCH', "/variants/{$small}", ['color_name' => 'Blue'])->assertUnprocessable()
        ->assertJsonPath('errors.color_name.0.code', 'prohibited');
});

describe('changing a variant', function () {
    beforeEach(function () {
        $this->productId = newProductId();
        [$this->first, $this->second] = array_column(addVariants($this->productId, ['variants' => [
            ['color_name' => 'Black', 'eye_size' => 52], ['color_name' => 'Black', 'eye_size' => 54],
        ]])->assertCreated()->json('data'), 'id');
    });

    it('changes price, reorder point, barcode and size, recording it', function () {
        variantWrite('PATCH', "/variants/{$this->first}", [
            'price' => '700', 'reorder_point' => 2, 'barcode' => '96385074', 'eye_size' => 50,
        ])->assertOk()
            ->assertJsonPath('data.price', '700.00')
            ->assertJsonPath('data.reorder_point', 2)
            ->assertJsonPath('data.barcode', '96385074')
            ->assertJsonPath('data.barcode_source', 'supplier')
            ->assertJsonPath('data.label', 'Black 50');

        $event = AuditEvent::query()->where('event', 'variant.updated')->sole();
        expect($event->subject_type)->toBe('variant')
            ->and($event->data['before']['price'])->toBeNull()
            ->and($event->data['after']['price'])->toBe('700.00');

        variantWrite('PATCH', "/variants/{$this->first}", ['price' => '700.00', 'barcode' => '96385074'])->assertOk();
        expect(AuditEvent::query()->where('event', 'variant.updated')->count())->toBe(1);

        variantWrite('PATCH', "/variants/{$this->first}", ['price' => null, 'barcode' => null])->assertOk()
            ->assertJsonPath('data.price', '500.00')->assertJsonPath('data.barcode', null)
            ->assertJsonPath('data.barcode_source', null);
    });

    it('refuses another\'s size or barcode', function () {
        variantWrite('PATCH', "/variants/{$this->second}", ['eye_size' => 52])->assertUnprocessable()
            ->assertJsonPath('errors.variant.0.code', 'variant_duplicate');
        $barcode = ProductVariant::query()->findOrFail($this->first)->barcode;
        variantWrite('PATCH', "/variants/{$this->second}", ['barcode' => $barcode])->assertUnprocessable()
            ->assertJsonPath('errors.barcode.0.code', 'barcode_taken');
        variantWrite('PATCH', "/variants/{$this->second}", ['color_name' => null, 'eye_size' => null])->assertUnprocessable()
            ->assertJsonPath('errors.color_name.0.code', 'required');
        variantWrite('PATCH', "/variants/{$this->second}", ['sph' => '1'])->assertUnprocessable()
            ->assertJsonPath('errors.sph.0.code', 'prohibited');
    });

    it('archives and brings back', function () {
        variantWrite('PATCH', "/variants/{$this->first}", ['archived' => true])->assertOk()
            ->assertJsonPath('data.archived_at', fn (?string $at) => $at !== null);
        variantWrite('PATCH', "/variants/{$this->first}", ['archived' => true])->assertOk();
        expect(AuditEvent::query()->where('event', 'variant.archived')->count())->toBe(1)
            ->and(AuditEvent::query()->where('event', 'variant.updated')->count())->toBe(0);

        variantWrite('PATCH', "/variants/{$this->first}", ['archived' => false])->assertOk()
            ->assertJsonPath('data.archived_at', null);
        expect(AuditEvent::query()->where('event', 'variant.updated')->count())->toBe(1);
    });

    it('changes nothing of an archived product but archiving a variant', function () {
        variantWrite('POST', "/products/{$this->productId}/archive")->assertOk();

        foreach ([['price' => '1'], ['archived' => false], ['archived' => true, 'price' => '1'], []] as $body) {
            variantWrite('PATCH', "/variants/{$this->first}", $body)->assertUnprocessable()
                ->assertJsonPath('errors.product.0.code', 'product_archived');
        }

        variantWrite('PATCH', "/variants/{$this->first}", ['archived' => true])->assertOk();
    });

    it('needs products.manage', function () {
        $this->actingAs(variantClerk(['products.view']), 'sanctum');

        variantWrite('PATCH', "/variants/{$this->first}", ['price' => '1'])->assertForbidden();
        addVariants($this->productId, ['variants' => [['color_code' => 'C9']]])->assertForbidden();
    });
});
