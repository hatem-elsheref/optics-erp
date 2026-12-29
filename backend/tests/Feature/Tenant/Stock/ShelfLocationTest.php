<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Branches\Models\Branch;
use App\Modules\Stock\Models\StockMovement;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

beforeEach(function () {
    $this->branch = Branch::factory()->create(['code' => 'A', 'name' => 'Maadi']);
    $this->other = Branch::factory()->create(['code' => 'B', 'name' => 'Dokki']);
    $this->actingAs(stockClerk(branches: [$this->branch, $this->other]), 'sanctum');
    $this->zed = shelfVariant('V-1', ['name' => 'Zed', 'reorder_point' => 3]);
    stockUp($this->branch, $this->zed, 2, '10.5');
    stockUp($this->other, $this->zed, 9, '11');
});

afterEach(fn () => expectStockConsistent());

/** @param  array<string, mixed>  $body */
function setShelf(string $variantId, array $body, ?Branch $branch = null): TestResponse
{
    return test()->withHeader('X-Branch-Id', ($branch ?? test()->branch)->id)
        ->patchJson(test()->tenantUrl("/api/stock/levels/{$variantId}"), $body);
}

it('sets the current branch\'s shelf and reorder point, leaving quantity, cost and the other branch alone', function () {
    $movements = StockMovement::query()->acrossBranches()->count();

    setShelf($this->zed->id, ['location' => 'درج 3', 'reorder_point' => 4])->assertOk()
        ->assertExactJson(['data' => ['variant_id' => $this->zed->id, 'location' => 'درج 3', 'reorder_point' => 4]]);

    $here = levelAt($this->branch, $this->zed);
    $there = levelAt($this->other, $this->zed);
    expect([$here->location, $here->reorder_point, $here->quantity, $here->avg_cost])->toBe(['درج 3', 4, 2, '10.5000'])
        ->and([$there->location, $there->reorder_point, $there->quantity, $there->avg_cost])->toBe([null, null, 9, '11.0000'])
        ->and(StockMovement::query()->acrossBranches()->count())->toBe($movements);

    stockGet('/stock')->assertJsonPath('data.0.location', 'درج 3')->assertJsonPath('data.0.reorder_point', 4)
        ->assertJsonPath('data.0.branch_reorder_point', 4)->assertJsonPath('data.0.status', 'low');
    stockGet('/stock', $this->other)->assertJsonPath('data.0.location', null)->assertJsonPath('data.0.reorder_point', 3)
        ->assertJsonPath('data.0.branch_reorder_point', null);

    $event = AuditEvent::query()->where('event', 'stock.level_updated')->sole();
    expect($event->branch_id)->toBe($this->branch->id)
        ->and($event->subject_id)->toBe($this->zed->id)
        ->and($event->subject_label)->toBe('V-1')
        ->and($event->data)->toEqual([
            'variant' => 'V-1',
            'before' => ['location' => null, 'reorder_point' => null],
            'after' => ['location' => 'درج 3', 'reorder_point' => 4],
        ]);
});

it('changes only the keys sent, and clears with null', function () {
    setShelf($this->zed->id, ['location' => 'رف B2', 'reorder_point' => 7])->assertOk();

    setShelf($this->zed->id, ['location' => 'درج 1'])->assertOk()->assertJsonPath('data.reorder_point', 7);
    setShelf($this->zed->id, ['reorder_point' => null])->assertOk()->assertJsonPath('data.location', 'درج 1');
    setShelf($this->zed->id, ['location' => ''])->assertOk()->assertJsonPath('data.location', null);
    // Nothing that differs is nothing to record.
    setShelf($this->zed->id, ['location' => null])->assertOk();
    setShelf($this->zed->id, [])->assertOk();

    expect(levelAt($this->branch, $this->zed)->reorder_point)->toBeNull()
        ->and(AuditEvent::query()->where('event', 'stock.level_updated')->count())->toBe(4);
});

it('makes a level at 0 for a variant never held here', function () {
    $never = shelfVariant('V-2', ['name' => 'Never']);

    setShelf($never->id, ['location' => 'درج 9'])->assertOk();

    $level = levelAt($this->branch, $never);
    expect([$level->quantity, $level->avg_cost, $level->location, $level->reorder_point])->toBe([0, '0.0000', 'درج 9', null])
        ->and(levelAt($this->other, $never))->toBeNull();

    // An empty body makes nothing.
    $none = shelfVariant('V-3', ['name' => 'None']);
    setShelf($none->id, [])->assertOk()->assertJsonPath('data.location', null);
    expect(levelAt($this->branch, $none))->toBeNull();
});

it('finds stock by its shelf, under every status, with counts that add up', function () {
    $never = shelfVariant('V-2', ['name' => 'Never', 'reorder_point' => 1]);
    shelfVariant('V-3', ['name' => 'Elsewhere', 'reorder_point' => 1]);
    setShelf($never->id, ['location' => 'درج 3'])->assertOk();
    setShelf($this->zed->id, ['location' => 'درج 5'])->assertOk();
    setShelf($this->zed->id, ['location' => 'رف 8'], $this->other)->assertOk();

    stockGet('/stock?q=درج')->assertOk()->assertJsonPath('meta.total', 2)
        ->assertJsonPath('meta.counts', ['in' => 1, 'low' => 1, 'out' => 1]);
    stockGet('/stock?q=درج&status=out')->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.variant.id', $never->id);
    stockGet('/stock?q=درج 5&status=low&sort=-quantity')->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.variant.id', $this->zed->id);
    // Found by name too, never moved and meant to be kept: still counted once beside the shelved ones.
    shelfVariant('V-4', ['name' => 'درج العرض', 'reorder_point' => 1]);
    stockGet('/stock?q=درج')->assertJsonPath('meta.counts', ['in' => 1, 'low' => 1, 'out' => 2]);
    stockGet('/stock?q=درج&status=out')->assertJsonPath('meta.total', 2)->assertJsonCount(2, 'data');
    // Another branch's shelf is not this one's.
    stockGet('/stock?q=رف')->assertJsonPath('meta.total', 0);
});

it('takes stock.adjust, the branch header, a known variant and sane values', function () {
    setShelf('01ARZ3NDEKTSV4RRFFQ69G5FAV', ['location' => 'x'])->assertNotFound();
    test()->patchJson(test()->tenantUrl("/api/stock/levels/{$this->zed->id}"), ['location' => 'x'], ['X-Branch-Id' => ''])
        ->assertUnprocessable()->assertJsonPath('errors.branch.0.code', 'branch_required');
    setShelf($this->zed->id, ['location' => str_repeat('a', 41)])->assertUnprocessable()
        ->assertJsonPath('errors.location.0.code', 'max');
    setShelf($this->zed->id, ['reorder_point' => -1])->assertUnprocessable()
        ->assertJsonPath('errors.reorder_point.0.code', 'min');

    $this->actingAs(stockClerk(['products.view']), 'sanctum');
    setShelf($this->zed->id, ['location' => 'x'])->assertForbidden();
});

it('gives a variant that holds no stock no shelf', function () {
    $lens = shelfVariant('V-L', ['name' => 'Lens', 'kind' => 'spectacle_lens', 'stock_mode' => 'ordered']);

    setShelf($lens->id, ['location' => 'درج 1'])->assertUnprocessable()
        ->assertJsonPath('errors.variant_id.0.code', 'product_ordered_no_stock');
    setShelf($lens->id, [])->assertUnprocessable();

    expect(levelAt($this->branch, $lens))->toBeNull();
});

it('keeps shelf digits in one form, however they are typed or searched', function () {
    setShelf($this->zed->id, ['location' => 'درج ٣'])->assertOk()->assertJsonPath('data.location', 'درج 3');

    stockGet('/stock?q='.urlencode('درج 3'))->assertJsonPath('meta.total', 1);
    stockGet('/stock?q='.urlencode('درج ٣'))->assertJsonPath('meta.total', 1);
    stockGet('/stock?q='.urlencode('درج ۳'))->assertJsonPath('meta.total', 1);
    // The same shelf typed the other way is no change.
    setShelf($this->zed->id, ['location' => 'درج ٣'])->assertOk();

    expect(AuditEvent::query()->where('event', 'stock.level_updated')->count())->toBe(1);
});

it('reads a shelf search in a fixed number of queries', function () {
    foreach (range(2, 6) as $i) {
        setShelf(shelfVariant("V-{$i}")->id, ['location' => "درج {$i}"])->assertOk();
    }
    $count = function (string $query): int {
        DB::connection('tenant')->flushQueryLog();
        DB::connection('tenant')->enableQueryLog();
        stockGet('/stock?q='.urlencode($query))->assertOk();

        return count(DB::connection('tenant')->getQueryLog());
    };

    // One row and five rows cost the same.
    $one = $count('درج 2');
    expect($count('درج'))->toBe($one)->and($one)->toBeLessThanOrEqual(12);
});

it('names the current branch\'s shelf wherever a document picks a variant, in the same number of queries', function () {
    $this->zed->update(['barcode' => '12345678']);
    setShelf($this->zed->id, ['location' => 'درج 3'])->assertOk();
    $count = function (string $path, ?Branch $branch = null): array {
        DB::connection('tenant')->flushQueryLog();
        DB::connection('tenant')->enableQueryLog();
        $response = stockGet($path, $branch)->assertOk();

        return [$response, count(DB::connection('tenant')->getQueryLog())];
    };

    [$lookup, $lookupQueries] = $count('/variants/lookup?barcode=12345678');
    $lookup->assertJsonPath('data.location_here', 'درج 3')->assertJsonPath('data.quantity_here', 2);
    [$elsewhere] = $count('/variants/lookup?barcode=12345678', $this->other);
    $elsewhere->assertJsonPath('data.location_here', null)->assertJsonPath('data.quantity_here', 9);

    [$product, $productQueries] = $count("/products/{$this->zed->product_id}");
    $product->assertJsonPath('data.variants.0.location_here', 'درج 3')->assertJsonPath('data.variants.0.quantity_here', 2);

    // Pinned as before the shelf was added (5 each): it rides on the read that already brings the quantity.
    expect($lookupQueries)->toBe(5)->and($productQueries)->toBe(5);
});

it('shows each branch\'s shelf on a variant\'s stock by branch', function () {
    setShelf($this->zed->id, ['location' => 'رف A'])->assertOk();

    stockGet("/variants/{$this->zed->id}/stock")->assertOk()
        ->assertJsonPath('data.0.branch.code', 'A')->assertJsonPath('data.0.location', 'رف A')
        ->assertJsonPath('data.1.branch.code', 'B')->assertJsonPath('data.1.location', null);
});
