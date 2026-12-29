<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Catalog\Models\Brand;
use App\Modules\Catalog\Models\Product;
use App\Shared\Text\ArabicSearch;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

beforeEach(function () {
    $this->branch = Branch::factory()->create(['code' => 'A', 'name' => 'Maadi']);
    $this->other = Branch::factory()->create(['code' => 'B', 'name' => 'Dokki']);
    $this->brand = Brand::query()->create(['name' => 'Acme', 'name_search' => 'acme']);
    $this->actingAs(stockClerk(), 'sanctum');
    $this->zed = shelfVariant('V-1', ['name' => 'Zed', 'brand_id' => $this->brand->id, 'reorder_point' => 3]);
    $this->alpha = shelfVariant('V-2', ['name' => 'Alpha', 'kind' => 'accessory'], ['barcode' => '4006381333931']);
    $this->mid = shelfVariant('V-3', ['name' => 'Mid']);
    stockUp($this->branch, $this->zed, 2, '10.5');
    stockUp($this->branch, $this->alpha, 20, '1.2345');
    stockUp($this->branch, $this->mid, 1, '5', false);
    stockUp($this->other, $this->zed, 9, '11');
});

afterEach(fn () => expectStockConsistent());

describe('GET /api/stock', function () {
    it('lists the current branch\'s levels by name, with status and value', function () {
        stockGet('/stock')->assertOk()->assertJsonPath('meta.total', 3)
            ->assertJsonPath('data.0.product.name', 'Alpha')
            ->assertJsonPath('data.0.status', 'in')
            ->assertJsonPath('data.0.avg_cost', '1.2345')
            ->assertJsonPath('data.0.value', '24.69')
            ->assertJsonPath('data.0.variant.barcode', '4006381333931')
            ->assertJsonPath('data.1.product.name', 'Mid')
            ->assertJsonPath('data.1.quantity', 0)
            ->assertJsonPath('data.1.status', 'out')
            ->assertJsonPath('data.2.product.brand', ['id' => $this->brand->id, 'name' => 'Acme'])
            ->assertJsonPath('data.2.quantity', 2)
            ->assertJsonPath('data.2.reorder_point', 3)
            ->assertJsonPath('data.2.status', 'low');
    });

    it('filters, searches and sorts', function (string $query, array $skus) {
        expect(array_column(array_column(stockGet('/stock?'.$query)->assertOk()->json('data'), 'variant'), 'sku'))->toBe($skus);
    })->with([
        'in includes low' => ['status=in', ['V-2', 'V-1']],
        'low' => ['status=low', ['V-1']],
        'out' => ['status=out', ['V-3']],
        'kind' => ['kind=accessory', ['V-2']],
        'name' => ['q=zed', ['V-1']],
        'sku' => ['q=V-3', ['V-3']],
        'barcode' => ['q=4006381333931', ['V-2']],
        'by quantity' => ['sort=quantity', ['V-3', 'V-1', 'V-2']],
        'most first' => ['sort=-quantity', ['V-2', 'V-1', 'V-3']],
    ]);

    it('filters by brand, pages, and refuses what it does not know', function () {
        stockGet("/stock?brand_id={$this->brand->id}")->assertJsonPath('meta.total', 1);
        stockGet('/stock?per_page=10&page=2')->assertJsonPath('meta.total', 3)->assertJsonCount(0, 'data');
        stockGet('/stock?sort=value')->assertUnprocessable();
        stockGet('/stock?status=none')->assertUnprocessable();
    });

    it('hides an archived variant once nothing is left of it', function () {
        $this->zed->update(['archived_at' => now()]);
        $this->mid->update(['archived_at' => now()]);

        stockGet('/stock')->assertJsonPath('meta.total', 2)->assertJsonPath('data.1.status', 'in');
    });

    it('takes the branch\'s own reorder point first', function () {
        DB::table('stock_levels')->where(['branch_id' => $this->branch->id, 'variant_id' => $this->alpha->id])
            ->update(['reorder_point' => 25]);

        stockGet('/stock?status=low')->assertJsonPath('meta.total', 2)->assertJsonPath('data.0.reorder_point', 25);
    });

    it('lists as out what never moved here but has a reorder point', function () {
        $never = shelfVariant('V-4', ['name' => 'Never', 'reorder_point' => 1]);
        $own = shelfVariant('V-5', ['name' => 'Own'], ['reorder_point' => 0]);
        shelfVariant('V-6', ['name' => 'Unwanted']);
        shelfVariant('V-7', ['name' => 'Gone', 'reorder_point' => 1], ['archived_at' => now()]);
        shelfVariant('V-8', ['name' => 'Dropped', 'reorder_point' => 1, 'archived_at' => now()]);
        shelfVariant('V-9', ['name' => 'Ordered', 'kind' => 'spectacle_lens', 'stock_mode' => 'ordered', 'reorder_point' => 1]);

        DB::connection('tenant')->enableQueryLog();
        $response = stockGet('/stock?status=out')->assertOk()->assertJsonPath('meta.total', 3)
            ->assertJsonPath('data.0.variant.id', $this->mid->id)
            ->assertJsonPath('data.1.variant.id', $never->id)
            ->assertJsonPath('data.1.quantity', 0)
            ->assertJsonPath('data.1.status', 'out')
            ->assertJsonPath('data.1.reorder_point', 1)
            ->assertJsonPath('data.1.avg_cost', '0.0000')
            ->assertJsonPath('data.1.value', '0.00')
            ->assertJsonPath('data.2.variant.id', $own->id)
            ->assertJsonPath('data.2.reorder_point', 0);
        $reads = array_filter(DB::connection('tenant')->getQueryLog(), fn (array $q) => str_contains($q['query'], 'stock_levels'));

        // The counts (which hold the page's total), where the page ends, its ids and its rows, however many there are.
        expect($reads)->toHaveCount(4)->and($response->json('data'))->toHaveCount(3);

        foreach (['', '?status=in', '?status=low'] as $query) {
            $skus = array_column(array_column(stockGet('/stock'.$query)->json('data'), 'variant'), 'sku');
            expect(array_intersect($skus, ['V-4', 'V-5', 'V-6']))->toBe([], $query);
        }
    });

    it('needs a branch and products.view', function () {
        $this->getJson($this->tenantUrl('/api/stock'))->assertUnprocessable();
        $this->actingAs(stockClerk(['stock.adjust']), 'sanctum');
        stockGet('/stock')->assertForbidden();
    });
});

it('pages the out list the same however it finds where a page ends', function () {
    $expected = [];

    // Names out of order and shared, products with several variants, and some with nothing out between them.
    foreach (range(1, 30) as $i) {
        $name = sprintf('Out %02d', ($i * 7) % 13);
        $product = shelfVariant("O-{$i}", ['name' => $name, 'reorder_point' => $i % 5 === 0 ? null : 1])->product;
        $second = $product->variants()->create(['sku' => "O-{$i}b", 'signature' => "O-{$i}b"]);

        if ($i % 5 !== 0) {
            foreach ([...$product->variants()->pluck('id')] as $id) {
                $expected[] = [$name, $id];
            }
        } elseif ($i % 10 === 0) {
            // Moved and emptied: out though nothing says to keep it.
            stockUp($this->branch, $second, 1, '1', false);
            $expected[] = [$name, $second->id];
        }
    }

    foreach (['name' => 1, '-name' => -1] as $sort => $direction) {
        usort($expected, fn (array $a, array $b): int => $direction * strcmp($a[0], $b[0]) ?: strcmp($a[1], $b[1]));
        $listed = [];

        foreach (range(1, 7) as $page) {
            $response = stockGet("/stock?q=Out&status=out&per_page=10&page={$page}&sort={$sort}")->assertOk()
                ->assertJsonPath('meta.total', count($expected));
            $listed = [...$listed, ...array_column(array_column($response->json('data'), 'variant'), 'id')];
        }

        expect($listed)->toBe(array_column($expected, 1), $sort);
    }

    $byId = array_column($expected, 1);
    sort($byId);

    foreach (['quantity', '-quantity'] as $sort) {
        $response = stockGet("/stock?q=Out&status=out&per_page=10&page=2&sort={$sort}")->assertOk();

        expect(array_column(array_column($response->json('data'), 'variant'), 'id'))->toBe(array_slice($byId, 10, 10), $sort);
    }
});

describe('GET /api/stock meta.counts', function () {
    it('counts each status under the other filters, whatever status is asked for', function () {
        shelfVariant('V-4', ['name' => 'Never', 'reorder_point' => 1]);
        shelfVariant('V-5', ['name' => 'Unwanted']);

        foreach (['', '?status=low', '?status=out&per_page=10&page=2'] as $query) {
            stockGet('/stock'.$query)->assertOk()->assertJsonPath('meta.counts', ['in' => 2, 'low' => 1, 'out' => 2]);
        }

        // Each count is what its own list holds.
        foreach (['in' => 2, 'low' => 1, 'out' => 2] as $status => $count) {
            stockGet('/stock?status='.$status)->assertJsonPath('meta.total', $count);
        }

        stockGet("/stock?brand_id={$this->brand->id}")->assertJsonPath('meta.counts', ['in' => 1, 'low' => 1, 'out' => 0]);
        stockGet('/stock?kind=accessory')->assertJsonPath('meta.counts', ['in' => 1, 'low' => 0, 'out' => 0]);
        stockGet('/stock?q=never')->assertJsonPath('meta.counts', ['in' => 0, 'low' => 0, 'out' => 1]);
        stockGet('/stock?q=nothing')->assertJsonPath('meta.counts', ['in' => 0, 'low' => 0, 'out' => 0]);
    });

    it('counts in one read', function () {
        DB::connection('tenant')->enableQueryLog();
        stockGet('/stock?status=low')->assertOk();
        $reads = array_filter(DB::connection('tenant')->getQueryLog(), fn (array $q) => str_contains($q['query'], 'stock_levels'));

        // The counts, which hold the page's total, and the page.
        expect($reads)->toHaveCount(2);
    });
});

describe('a variant across branches', function () {
    it('shows every branch the person may see, zeros too', function () {
        $this->actingAs(stockClerk(['products.view', 'costs.view', 'branches.all']), 'sanctum');

        stockGet("/variants/{$this->zed->id}/stock")->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.branch', ['id' => $this->branch->id, 'name' => 'Maadi', 'code' => 'A'])
            ->assertJsonPath('data.0.quantity', 2)->assertJsonPath('data.0.status', 'low')
            ->assertJsonPath('data.0.value', '21.00')
            ->assertJsonPath('data.1.quantity', 9)->assertJsonPath('data.1.avg_cost', '11.0000');

        stockGet("/variants/{$this->alpha->id}/stock")->assertJsonPath('data.1.quantity', 0)
            ->assertJsonPath('data.1.status', 'out')->assertJsonPath('data.1.avg_cost', '0.0000');
    });

    it('keeps to the allowed branches', function () {
        stockGet("/variants/{$this->zed->id}/stock")->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.branch.id', $this->branch->id);
        stockGet("/variants/{$this->zed->id}/movements?branch_id={$this->other->id}")->assertForbidden()
            ->assertJsonPath('errors.branch_id.0.code', 'branch_forbidden');
    });
});

describe('movements', function () {
    it('lists a branch\'s movements newest first with where they came from', function () {
        adjust('damaged', [['variant_id' => $this->zed->id, 'quantity' => 1]], ['note' => 'dropped']);
        $user = auth()->user();

        $response = stockGet("/variants/{$this->zed->id}/movements")->assertOk()->assertJsonPath('meta.total', 2)
            ->assertJsonPath('data.0.type', 'damaged')
            ->assertJsonPath('data.0.quantity', -1)
            ->assertJsonPath('data.0.quantity_after', 1)
            ->assertJsonPath('data.0.unit_cost', '10.5000')
            ->assertJsonPath('data.0.avg_cost_after', '10.5000')
            ->assertJsonPath('data.0.note', 'dropped')
            ->assertJsonPath('data.0.user', ['id' => $user->id, 'name' => $user->name])
            ->assertJsonPath('data.0.source.type', 'stock_adjustment')
            ->assertJsonPath('data.1.type', 'opening');

        expect($response->json('data.0.source.number'))->toStartWith('ADJ-A-')
            ->and($response->json('data.0.source.date'))->not->toBeNull();
    });

    it('reads another allowed branch, and needs one branch or the other', function () {
        $this->actingAs(stockClerk(['products.view', 'branches.all']), 'sanctum');

        stockGet("/variants/{$this->zed->id}/movements?branch_id={$this->other->id}")->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.quantity', 9);
        $this->flushHeaders()->getJson($this->tenantUrl("/api/variants/{$this->zed->id}/movements"))
            ->assertUnprocessable()->assertJsonPath('errors.branch.0.code', 'branch_required');
    });

    it('reads the sources in one query, however many movements', function () {
        foreach (range(1, 4) as $i) {
            adjust('found', [['variant_id' => $this->zed->id, 'quantity' => 1, 'unit_cost' => '1']]);
        }

        DB::connection('tenant')->enableQueryLog();
        stockGet("/variants/{$this->zed->id}/movements")->assertOk();
        $log = DB::connection('tenant')->getQueryLog();
        $reads = array_filter($log, fn (array $q) => str_contains($q['query'], 'from `stock_adjustments`'));

        expect($reads)->toHaveCount(1);
    });
});

describe('valuation', function () {
    it('totals each allowed branch', function () {
        stockGet('/stock/valuation')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.branch.code', 'A')->assertJsonPath('data.0.quantity', 22)
            ->assertJsonPath('data.0.value', '45.69')
            ->assertJsonPath('meta.totals', ['quantity' => 22, 'value' => '45.69']);

        $this->actingAs(stockClerk(['costs.view', 'branches.all']), 'sanctum');
        stockGet('/stock/valuation')->assertJsonCount(2, 'data')->assertJsonPath('data.1.value', '99.00')
            ->assertJsonPath('meta.totals', ['quantity' => 31, 'value' => '144.69']);
    });
});

describe('the home page\'s low-stock count', function () {
    it('counts each branch the reader may work in, with or without a branch header', function () {
        stockGet('/dashboard')->assertOk()->assertJsonPath('data.low_stock_by_branch', [$this->branch->id => 1]);

        $this->actingAs(stockClerk(['products.view', 'branches.all']), 'sanctum');
        $expected = [$this->branch->id => 1, $this->other->id => 0];
        ksort($expected);
        DB::connection('tenant')->enableQueryLog();
        $response = $this->flushHeaders()->getJson($this->tenantUrl('/api/dashboard'))->assertOk()
            ->assertJsonMissingPath('data.low_stock');
        $reads = array_filter(DB::connection('tenant')->getQueryLog(), fn (array $q) => str_contains($q['query'], 'stock_levels'));

        $counts = $response->json('data.low_stock_by_branch');
        ksort($counts);
        expect($counts)->toBe($expected)->and($reads)->toHaveCount(1);
    });

    it('counts exactly what the low list shows: some left, at or under the reorder point', function () {
        // One low (Zed, 2 of 3) and one at zero with a reorder point (Mid), which is out, not low.
        $this->mid->update(['reorder_point' => 2]);

        stockGet('/dashboard')->assertOk()->assertJsonPath('data.low_stock', 1);
        stockGet('/stock?status=low')->assertJsonCount(1, 'data')->assertJsonPath('data.0.variant.sku', 'V-1');

        $this->zed->product->update(['archived_at' => now()]);
        stockGet('/dashboard')->assertJsonPath('data.low_stock', 0);
        stockGet('/stock?status=low')->assertJsonCount(0, 'data');
    });

    it('is left out without a branch or products.view', function () {
        $this->getJson($this->tenantUrl('/api/dashboard'))->assertOk()->assertJsonMissingPath('data.low_stock');
        $this->actingAs(stockClerk([]), 'sanctum');
        stockGet('/dashboard')->assertJsonMissingPath('data.low_stock')->assertJsonMissingPath('data.low_stock_by_branch');
    });
});

describe('GET /api/stock?q=', function () {
    beforeEach(function () {
        $glasses = shelfVariant('V-10', ['name' => 'نظارة أطفال', 'name_search' => ArabicSearch::normalise('نظارة أطفال')]);
        $rayban = shelfVariant('V-20', ['name' => 'Ray-Ban RB5154', 'name_search' => ArabicSearch::normalise('Ray-Ban RB5154')]);
        $second = $rayban->product->variants()->create(['sku' => 'V-21', 'signature' => 'V-21', 'barcode' => '2000000000213']);
        stockUp($this->branch, $glasses, 1, '1');
        stockUp($this->branch, $rayban, 1, '1');
        stockUp($this->branch, $second, 1, '1');
    });

    it('finds by the product every variant of it, and by sku or barcode that variant alone', function (string $q, array $skus) {
        $response = stockGet('/stock?q='.urlencode($q))->assertOk()->assertJsonPath('meta.counts.in', count($skus));

        expect(array_column(array_column($response->json('data'), 'variant'), 'sku'))->toEqualCanonicalizing($skus);
    })->with([
        'an Arabic word, written without its hamza' => ['اطفال', ['V-10']],
        'a Latin model fragment' => ['rb51', ['V-20', 'V-21']],
        'a product code' => ['P-V-20', ['V-20', 'V-21']],
        'a sku' => ['V-21', ['V-21']],
        'a barcode' => ['2000000000213', ['V-21']],
        'nothing' => ['zzzz', []],
    ]);

    it('finds the same when the words match more products than are listed by id', function () {
        $like = Product::query()->firstOrFail()->getAttributes();

        Product::query()->insert(array_map(fn (int $i): array => [
            ...$like, 'id' => (string) Str::ulid(), 'code' => "Z-{$i}", 'name' => "Ray {$i}", 'name_search' => "ray {$i}",
        ], range(1, 250)));

        $response = stockGet('/stock?q=ray')->assertOk()->assertJsonPath('meta.counts.in', 2);

        expect(array_column(array_column($response->json('data'), 'variant'), 'sku'))->toEqualCanonicalizing(['V-20', 'V-21']);
    });
});
