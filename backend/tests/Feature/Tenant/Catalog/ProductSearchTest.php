<?php

declare(strict_types=1);

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Product;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    $this->branch = Branch::factory()->create();
    $user = User::factory()->create(['role_id' => Role::factory()->create(['permissions' => ['products.view']])->id]);
    $user->branches()->attach($this->branch->id);
    $this->actingAs($user, 'sanctum');
});

/**
 * @param  array<string, mixed>  $attributes
 * @param  list<array<string, mixed>>  $variants
 */
function searchable(string $name, array $attributes = [], array $variants = [[]]): Product
{
    static $n = 0;
    $n++;

    $product = Product::query()->create([
        'kind' => 'frame', 'name' => $name, 'code' => sprintf('P-2026-%06d', $n), 'price' => '100', ...$attributes,
    ]);

    foreach ($variants as $i => $variant) {
        $product->variants()->create(['sku' => sprintf('V-%07d', $n * 100 + $i), 'signature' => "s{$i}", ...$variant]);
    }

    return $product;
}

/** @return list<string> the names found, in order */
function found(string $query): array
{
    return test()->withHeader('X-Branch-Id', test()->branch->id)
        ->getJson(test()->tenantUrl('/api/products?'.$query))->assertOk()->json('data.*.name');
}

it('finds a scanned barcode first, however it was typed', function (string $q) {
    searchable('By barcode', variants: [['barcode' => '2000000000015']]);
    searchable('Name has 2000000000015 in it');

    expect(found('q='.urlencode($q))[0])->toBe('By barcode');
})->with(["2000000000015\n", ' ٢٠٠٠٠٠٠٠٠٠٠١٥ ']);

it('finds a UPC-A scan of a barcode kept as EAN-13', function () {
    searchable('Supplier', variants: [['barcode' => '0012345678905']]);
    searchable('Other');

    expect(found('q=012345678905'))->toBe(['Supplier']);
});

it('finds a SKU exactly and a product code by its start, ranked above names', function () {
    $a = searchable('Alpha');
    $b = searchable('Beta');
    searchable('Mentions '.$a->code);
    $sku = $a->variants()->value('sku');

    expect(found('q='.strtolower($sku)))->toBe(['Alpha'])
        ->and(found('q='.substr($sku, 0, -1)))->toBe([])
        ->and(found('q='.$a->code))->toBe(['Alpha', 'Mentions '.$a->code])
        ->and(found('q=P-2026'))->toHaveCount(3)
        ->and(found('q='.$b->code))->toBe(['Beta']);
});

it('matches names however Arabic is written', function (string $q) {
    searchable('نظارة شمسية');
    searchable('عدسة');

    expect(found('q='.urlencode($q)))->toBe(['نظارة شمسية']);
})->with(['نظارة', 'نظاره', 'نَظَّارة']);

it('takes wildcards as written, and a search of only marks finds nothing', function () {
    searchable('100% cotton');
    searchable('Other');

    expect(found('q='.urlencode('%')))->toBe(['100% cotton'])
        ->and(found('q=_'))->toBe([])
        ->and(found('q='.urlencode('ــ')))->toBe([]);
});

it('filters by kind and brand, and lists the newest first', function () {
    $brand = Brand::query()->create(['name' => 'Ray-Ban']);
    $this->travel(-2)->minutes();
    searchable('Old', ['brand_id' => $brand->id]);
    $this->travelBack();
    searchable('Solution', ['kind' => 'solution']);

    expect(found(''))->toBe(['Solution', 'Old'])
        ->and(found('kind=solution'))->toBe(['Solution'])
        ->and(found('brand_id='.$brand->id))->toBe(['Old']);
});

it('pages the rows with their brand and counts', function () {
    $brand = Brand::query()->create(['name' => 'Ray-Ban']);
    $product = searchable('Row', ['brand_id' => $brand->id], [[], [], ['archived_at' => now()]]);

    $this->getJson($this->tenantUrl('/api/products?per_page=10'))->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('meta.per_page', 10)
        ->assertJsonPath('data.0', [
            'id' => $product->id, 'code' => $product->code, 'kind' => 'frame', 'name' => 'Row',
            'brand' => ['id' => $brand->id, 'name' => 'Ray-Ban'], 'price' => '100.00', 'stock_mode' => 'stocked',
            'variants_count' => 2, 'quantity_here' => 0, 'stock_status' => 'out', 'archived_at' => null,
        ]);
});

it('validates the filters', function (string $query, string $field) {
    $this->getJson($this->tenantUrl('/api/products?'.$query))->assertUnprocessable()->assertJsonPath("errors.{$field}.0.code", 'in');
})->with([['stock=none', 'stock'], ['kind=watch', 'kind'], ['archived=yes', 'archived'], ['per_page=11', 'per_page']]);

it('leaves lenses ordered from the lab out of every stock filter, not out of the list', function () {
    searchable('Ordered lens', ['kind' => 'spectacle_lens', 'stock_mode' => 'ordered'], []);
    searchable('Frame');

    expect(found(''))->toEqualCanonicalizing(['Ordered lens', 'Frame'])
        ->and(found('stock=out'))->toBe(['Frame'])
        ->and(found('stock=in'))->toBe([])
        ->and(found('stock=low'))->toBe([]);
});

describe('with stock levels', function () {
    function level(Product $product, int $quantity, ?int $reorderPoint = null, ?string $branchId = null, int $variant = 0): void
    {
        DB::table('stock_levels')->insert([
            'branch_id' => $branchId ?? test()->branch->id,
            'variant_id' => $product->variants()->orderBy('sku')->pluck('id')[$variant],
            'quantity' => $quantity,
            'reorder_point' => $reorderPoint,
        ]);
    }

    it('sums the current branch and filters on it', function () {
        $elsewhere = Branch::factory()->create(['code' => 'ELSEWHERE'])->id;
        $low = searchable('Low by product', ['reorder_point' => 2], [[], []]);
        level($low, 2);
        level($low, 9, variant: 1);
        $byVariant = searchable('Low by variant', ['reorder_point' => 1], [['reorder_point' => 5]]);
        level($byVariant, 4);
        $byLevel = searchable('Low by branch', [], [['reorder_point' => 1]]);
        level($byLevel, 3, 3);
        level(searchable('Branch raises nothing', ['reorder_point' => 5]), 3, 0);
        level(searchable('No point set'), 1);
        level(searchable('Empty', ['reorder_point' => 2]), 0);
        $away = searchable('Only elsewhere', ['reorder_point' => 2]);
        level($away, 1, branchId: $elsewhere);
        level(searchable('Archived variant low', ['reorder_point' => 2], [['archived_at' => now()]]), 1);
        searchable('Never stocked');

        expect(found('stock=low'))->toEqualCanonicalizing(['Low by product', 'Low by variant', 'Low by branch'])
            ->and(found('stock=out'))->toEqualCanonicalizing(['Empty', 'Only elsewhere', 'Never stocked'])
            ->and(found('stock=in'))->toHaveCount(6);

        $rows = collect($this->withHeader('X-Branch-Id', $this->branch->id)
            ->getJson($this->tenantUrl('/api/products'))->json('data'))->pluck('quantity_here', 'name');

        expect($rows['Low by product'])->toBe(11)
            ->and($rows['Only elsewhere'])->toBe(0);
    });

    it('says how each row stands here, and nothing for a lens ordered from the lab', function () {
        $low = searchable('Low', ['reorder_point' => 2], [[], []]);
        level($low, 2);
        level($low, 9, variant: 1);
        level(searchable('In', ['reorder_point' => 1]), 5);
        level(searchable('Empty', ['reorder_point' => 2]), 0);
        level(searchable('Archived variant low', ['reorder_point' => 2], [['archived_at' => now()], []]), 1);
        level(searchable('Archived', ['reorder_point' => 2, 'archived_at' => now()]), 1);
        searchable('Never stocked');
        searchable('Ordered', ['kind' => 'spectacle_lens', 'stock_mode' => 'ordered'], []);

        $rows = fn (string $query) => collect($this->withHeader('X-Branch-Id', $this->branch->id)
            ->getJson($this->tenantUrl('/api/products?'.$query))->assertOk()->json('data'))->pluck('stock_status', 'name')->all();

        expect($rows(''))->toEqualCanonicalizing([
            'Low' => 'low', 'In' => 'in', 'Empty' => 'out', 'Archived variant low' => 'in', 'Never stocked' => 'out', 'Ordered' => null,
        ])
            ->and($rows('archived=1'))->toBe(['Archived' => 'in'])
            ->and($rows('archived=1&stock=low'))->toBe([]);
    });

    it('gives each variant of a product its quantity and status here', function () {
        $elsewhere = Branch::factory()->create(['code' => 'ELSEWHERE'])->id;
        $product = searchable('Frame', ['reorder_point' => 2], [[], ['reorder_point' => 6], [], [], [], ['archived_at' => now()]]);
        level($product, 9);
        level($product, 5, variant: 1);
        level($product, 3, 3, variant: 2);
        level($product, 0, variant: 3);
        level($product, 7, branchId: $elsewhere, variant: 4);
        level($product, 1, variant: 5);
        $url = $this->tenantUrl("/api/products/{$product->id}");

        $without = $this->getJson($url)->assertOk()->json('data.variants.0');

        expect($without)->not->toHaveKeys(['quantity_here'])->not->toHaveKey('stock_status');

        DB::enableQueryLog();
        $variants = $this->withHeader('X-Branch-Id', $this->branch->id)->getJson($url)->assertOk()->json('data.variants');
        $levelReads = array_filter(DB::getQueryLog(), fn (array $query) => str_contains($query['query'], 'stock_levels'));
        DB::disableQueryLog();

        expect(array_map(fn (array $v) => [$v['quantity_here'], $v['stock_status']], $variants))->toBe([
            [9, 'in'], [5, 'low'], [3, 'low'], [0, 'out'], [0, 'out'], [1, 'in'],
        ])->and($levelReads)->toHaveCount(1);
    });

    it('has nothing here without a current branch', function () {
        level(searchable('Stocked'), 3);

        $this->getJson($this->tenantUrl('/api/products'))->assertOk()->assertJsonPath('data.0.quantity_here', 0);
        $this->getJson($this->tenantUrl('/api/products?stock=in'))->assertOk()->assertJsonCount(0, 'data');
    });
});
