<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Product;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

/** PATCH /api/brands/{id}: the branch twice, the bound brand, its locked read with kinds, delete, insert, audit. */
const QUERIES_PATCH_BRAND = 7;

const ALL_KINDS = ['frame', 'sunglasses', 'spectacle_lens', 'contact_lens', 'solution', 'accessory'];

beforeEach(function () {
    $this->branch = Branch::factory()->create(['code' => 'MAADI']);
});

/** @param  list<string>  $permissions */
function brandClerk(array $permissions = ['products.view', 'products.manage']): User
{
    $user = User::factory()->create([
        'role_id' => Role::factory()->create(['permissions' => $permissions])->id,
        'locale' => 'en',
    ]);
    $user->branches()->attach(test()->branch->id);

    return $user;
}

/** @param  array<string, mixed>  $data */
function brandWrite(string $method, string $path, array $data = []): TestResponse
{
    return test()->withHeader('X-Branch-Id', test()->branch->id)->json($method, test()->tenantUrl('/api'.$path), $data);
}

/** @param  list<string>  $kinds */
function brandOf(string $name, array $kinds): Brand
{
    $brand = Brand::query()->create(['name' => $name]);
    DB::table('brand_kinds')->insert(array_map(fn (string $kind) => ['brand_id' => $brand->id, 'kind' => $kind], $kinds));

    return $brand;
}

/** @param  array<string, mixed>  $attributes */
function backfillProduct(array $attributes): Product
{
    static $n = 0;
    $n++;

    return Product::query()->create(['name' => "P{$n}", 'code' => sprintf('P-2026-%06d', $n), 'price' => '1', ...$attributes]);
}

/** @return list<string> */
function kindsOf(Brand $brand): array
{
    return DB::table('brand_kinds')->where('brand_id', $brand->id)->orderBy('kind')->pluck('kind')->all();
}

describe('the backfill', function () {
    it('gives each brand the kinds its products have, and an unused brand every kind', function () {
        $frames = Brand::query()->create(['name' => 'Ray-Ban']);
        $lenses = Brand::query()->create(['name' => 'Acuvue']);
        $unused = Brand::query()->create(['name' => 'Nobody']);
        backfillProduct(['kind' => 'frame', 'brand_id' => $frames->id]);
        backfillProduct(['kind' => 'frame', 'brand_id' => $frames->id]);
        backfillProduct(['kind' => 'sunglasses', 'brand_id' => $frames->id]);
        backfillProduct(['kind' => 'contact_lens', 'brand_id' => $lenses->id, 'archived_at' => now()]);
        backfillProduct(['kind' => 'solution', 'brand_id' => null]);
        DB::table('brand_kinds')->delete();

        $migration = require database_path('migrations/tenant/2026_12_31_100100_create_brand_kinds.php');
        $migration->backfill(batch: 2);

        expect(kindsOf($frames))->toBe(['frame', 'sunglasses'])
            ->and(kindsOf($lenses))->toBe(['contact_lens'])
            ->and(kindsOf($unused))->toBe(collect(ALL_KINDS)->sort()->values()->all());
    });

    it('ends with the same rows when run again, or after a run that stopped halfway', function () {
        $frames = Brand::query()->create(['name' => 'Ray-Ban']);
        $unused = Brand::query()->create(['name' => 'Nobody']);
        backfillProduct(['kind' => 'frame', 'brand_id' => $frames->id]);
        backfillProduct(['kind' => 'sunglasses', 'brand_id' => $frames->id]);
        DB::table('brand_kinds')->delete();
        $migration = require database_path('migrations/tenant/2026_12_31_100100_create_brand_kinds.php');
        $rows = fn () => DB::table('brand_kinds')->orderBy('brand_id')->orderBy('kind')->get()
            ->map(fn (object $row) => "{$row->brand_id}:{$row->kind}")->all();

        $migration->backfill();
        $once = $rows();
        $migration->backfill();
        expect($rows())->toBe($once);

        // Halfway: some of each brand's rows written, the rest not.
        DB::table('brand_kinds')->where('brand_id', $frames->id)->where('kind', 'sunglasses')->delete();
        DB::table('brand_kinds')->where('brand_id', $unused->id)->whereIn('kind', ['solution', 'accessory'])->delete();
        $migration->backfill(batch: 1);
        expect($rows())->toBe($once)->and($once)->toHaveCount(2 + count(ALL_KINDS));
    });
});

describe('listing', function () {
    it('lists every brand with its kinds, or only those of a kind', function () {
        $this->actingAs(brandClerk(), 'sanctum');
        $rayban = brandOf('Ray-Ban', ['sunglasses', 'frame']);
        $acuvue = brandOf('Acuvue', ['contact_lens', 'solution']);

        $this->getJson($this->tenantUrl('/api/brands'))->assertOk()
            ->assertJsonPath('data', [
                ['id' => $acuvue->id, 'name' => 'Acuvue', 'kinds' => ['contact_lens', 'solution']],
                ['id' => $rayban->id, 'name' => 'Ray-Ban', 'kinds' => ['frame', 'sunglasses']],
            ]);

        $this->getJson($this->tenantUrl('/api/brands?kind=frame'))->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $rayban->id);
        $this->getJson($this->tenantUrl('/api/brands?kind=solution&q=acu'))->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $acuvue->id);
        $this->getJson($this->tenantUrl('/api/brands?kind=accessory'))->assertOk()->assertJsonCount(0, 'data');
        $this->getJson($this->tenantUrl('/api/brands?kind=watch'))->assertUnprocessable()
            ->assertJsonPath('errors.kind.0.code', 'in');
    });

    it('reads the list and the kinds in one query, however many brands', function (int $brands) {
        $this->actingAs(brandClerk(), 'sanctum');
        foreach (range(1, $brands) as $n) {
            brandOf("Brand {$n}", ['frame', 'sunglasses']);
        }
        $this->getJson($this->tenantUrl('/api/brands'))->assertOk();

        DB::connection('tenant')->enableQueryLog();
        DB::connection('tenant')->flushQueryLog();
        $this->getJson($this->tenantUrl('/api/brands?kind=frame'))->assertOk()->assertJsonCount($brands, 'data');
        $queries = array_column(DB::connection('tenant')->getQueryLog(), 'query');
        DB::connection('tenant')->disableQueryLog();

        expect(array_values(array_filter($queries, fn (string $sql) => str_contains($sql, 'brand'))))->toHaveCount(1);
    })->with([1, 30]);
});

describe('adding', function () {
    it('adds a brand with its kinds and records them', function () {
        $this->actingAs(brandClerk(), 'sanctum');

        $response = brandWrite('POST', '/brands', ['name' => 'Oakley', 'kinds' => ['sunglasses', 'frame']])
            ->assertCreated()
            ->assertJsonPath('data.name', 'Oakley')
            ->assertJsonPath('data.kinds', ['frame', 'sunglasses']);

        $brand = Brand::query()->findOrFail($response->json('data.id'));
        expect(kindsOf($brand))->toBe(['frame', 'sunglasses']);
        $event = AuditEvent::query()->where('event', 'brand.created')->sole();
        expect($event->data)->toBe(['kinds' => ['frame', 'sunglasses']]);
    });

    it('needs at least one known kind', function (array $input, string $field, string $code) {
        $this->actingAs(brandClerk(), 'sanctum');

        expect(brandWrite('POST', '/brands', ['name' => 'Oakley', ...$input])->assertUnprocessable()
            ->json('errors')[$field][0]['code'])->toBe($code);
        expect(Brand::query()->count())->toBe(0);
    })->with([
        'no kinds' => [[], 'kinds', 'required'],
        'empty' => [['kinds' => []], 'kinds', 'required'],
        'unknown' => [['kinds' => ['watch']], 'kinds.0', 'in'],
        'twice' => [['kinds' => ['frame', 'frame']], 'kinds.0', 'distinct'],
        'not a list' => [['kinds' => 'frame'], 'kinds', 'array'],
    ]);
});

describe('changing kinds', function () {
    it('replaces the kinds and records before and after', function () {
        $this->actingAs(brandClerk(), 'sanctum');
        $brand = brandOf('Ray-Ban', ['frame']);

        brandWrite('PATCH', "/brands/{$brand->id}", ['kinds' => ['sunglasses', 'frame']])->assertOk()
            ->assertJsonPath('data', ['id' => $brand->id, 'name' => 'Ray-Ban', 'kinds' => ['frame', 'sunglasses']]);

        expect(kindsOf($brand))->toBe(['frame', 'sunglasses']);
        $event = AuditEvent::query()->where('event', 'brand.updated')->sole();
        expect($event->subject_type)->toBe('brand')
            ->and($event->subject_id)->toBe($brand->id)
            ->and($event->data['before'])->toBe(['kinds' => ['frame']])
            ->and($event->data['after'])->toBe(['kinds' => ['frame', 'sunglasses']]);
    });

    it('changes them in a fixed number of queries', function () {
        $this->actingAs(brandClerk(), 'sanctum');
        $brand = brandOf('Ray-Ban', ['frame']);
        brandWrite('PATCH', "/brands/{$brand->id}", ['kinds' => ['frame', 'sunglasses']])->assertOk();

        DB::connection('tenant')->enableQueryLog();
        DB::connection('tenant')->flushQueryLog();
        brandWrite('PATCH', "/brands/{$brand->id}", ['kinds' => ALL_KINDS])->assertOk();
        $queries = count(DB::connection('tenant')->getQueryLog());
        DB::connection('tenant')->disableQueryLog();

        expect($queries)->toBe(QUERIES_PATCH_BRAND);
    });

    it('records nothing when the kinds are the same', function () {
        $this->actingAs(brandClerk(), 'sanctum');
        $brand = brandOf('Ray-Ban', ['frame', 'sunglasses']);

        brandWrite('PATCH', "/brands/{$brand->id}", ['kinds' => ['sunglasses', 'frame']])->assertOk();

        expect(AuditEvent::query()->where('event', 'brand.updated')->count())->toBe(0);
    });

    it('keeps at least one kind', function () {
        $this->actingAs(brandClerk(), 'sanctum');
        $brand = brandOf('Ray-Ban', ['frame']);

        brandWrite('PATCH', "/brands/{$brand->id}", ['kinds' => []])->assertUnprocessable()
            ->assertJsonPath('errors.kinds.0.code', 'required');
        expect(kindsOf($brand))->toBe(['frame']);
    });

    it('is for products.manage, with the active branch', function () {
        $brand = brandOf('Ray-Ban', ['frame']);
        $this->actingAs(brandClerk(), 'sanctum');
        $this->patchJson($this->tenantUrl("/api/brands/{$brand->id}"), ['kinds' => ['frame']])
            ->assertUnprocessable()->assertJsonPath('errors.branch.0.code', 'branch_required');

        $this->actingAs(brandClerk(['products.view']), 'sanctum');
        brandWrite('PATCH', "/brands/{$brand->id}", ['kinds' => ['frame']])->assertForbidden();

        $this->actingAs(brandClerk(), 'sanctum');
        brandWrite('PATCH', '/brands/01JZZZZZZZZZZZZZZZZZZZZZZZ', ['kinds' => ['frame']])->assertNotFound();
    });
});

describe('a product and its brand', function () {
    it('refuses a brand that is not for the product kind', function () {
        $this->actingAs(brandClerk(), 'sanctum');
        $acuvue = brandOf('Acuvue', ['contact_lens']);

        brandWrite('POST', '/products', ['kind' => 'frame', 'name' => 'RB', 'price' => '10', 'brand_id' => $acuvue->id])
            ->assertUnprocessable()->assertJsonPath('errors.brand_id.0.code', 'brand_kind_mismatch');
        expect(Product::query()->count())->toBe(0);

        brandWrite('POST', '/products', ['kind' => 'contact_lens', 'name' => 'Oasys', 'price' => '10', 'brand_id' => $acuvue->id])
            ->assertCreated();
    });

    it('checks a change of brand or of kind, and leaves other changes alone', function () {
        $this->actingAs(brandClerk(), 'sanctum');
        $rayban = brandOf('Ray-Ban', ['frame']);
        $acuvue = brandOf('Acuvue', ['contact_lens']);
        $id = brandWrite('POST', '/products', ['kind' => 'frame', 'name' => 'RB', 'price' => '10', 'brand_id' => $rayban->id])
            ->assertCreated()->json('data.id');

        brandWrite('PATCH', "/products/{$id}", ['brand_id' => $acuvue->id])
            ->assertUnprocessable()->assertJsonPath('errors.brand_id.0.code', 'brand_kind_mismatch');

        // The brand stops being for frames: the product keeps it until its brand or kind changes.
        DB::table('brand_kinds')->where('brand_id', $rayban->id)->update(['kind' => 'sunglasses']);
        brandWrite('PATCH', "/products/{$id}", ['name' => 'RB 2', 'brand_id' => $rayban->id])->assertOk();
        brandWrite('PATCH', "/products/{$id}", ['kind' => 'sunglasses'])->assertOk();
        brandWrite('PATCH', "/products/{$id}", ['kind' => 'frame'])
            ->assertUnprocessable()->assertJsonPath('errors.brand_id.0.code', 'brand_kind_mismatch');
        brandWrite('PATCH', "/products/{$id}", ['kind' => 'frame', 'brand_id' => null])->assertOk();
    });
});
