<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Suppliers\Models\Supplier;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI']);
    $this->actingAs(receiptClerk(['suppliers.view', 'purchases.manage', 'products.view']), 'sanctum');
    $this->supplier = Supplier::factory()->create();
    $this->a = shelfVariant('V-1');
    $this->b = shelfVariant('V-2');
    postedReceipt($this->supplier, [[$this->a, 1, '10']], ['received_on' => '2027-01-01']);
    postedReceipt($this->supplier, [[$this->b, 1, '20.5']], ['received_on' => '2027-02-01']);
});

function prices(string $query = ''): TestResponse
{
    return test()->getJson(test()->tenantUrl('/api/suppliers/'.test()->supplier->id.'/prices'.$query));
}

it('pages the last prices, newest first, naming each item', function () {
    $response = prices()->assertOk()->assertJsonPath('meta.total', 2)
        ->assertJsonPath('data.0.variant_id', $this->b->id)
        ->assertJsonPath('data.0.last_unit_cost', '20.5000')
        ->assertJsonPath('data.0.last_received_on', '2027-02-01')
        ->assertJsonPath('data.0.variant.sku', $this->b->sku)
        ->assertJsonPath('data.0.product.name', $this->b->product->name)
        ->assertJsonPath('data.1.variant_id', $this->a->id);
    expect($response->json('meta.per_page'))->toBe(15);
});

it('finds by SKU, product code or name', function () {
    $this->a->product->update(['name' => 'عدسة ممتازة']);

    foreach ([$this->a->sku, $this->a->product->code, urlencode('عدسه')] as $q) {
        expect(array_column(prices("?q={$q}")->assertOk()->json('data'), 'variant_id'))->toBe([$this->a->id]);
    }

    prices('?q=nothing-like-it')->assertOk()->assertJsonPath('meta.total', 0);
});

it('needs suppliers.view and a right to costs', function () {
    $this->actingAs(supplierClerk(['suppliers.view']), 'sanctum');
    prices()->assertForbidden();

    $this->actingAs(supplierClerk(['costs.view']), 'sanctum');
    prices()->assertForbidden();

    $this->actingAs(supplierClerk(['suppliers.view', 'costs.view']), 'sanctum');
    prices()->assertOk();
});

it('reads the list in a fixed number of queries', function () {
    DB::connection('tenant')->enableQueryLog();
    DB::connection('tenant')->flushQueryLog();
    prices('?per_page=10')->assertOk();
    $two = count(DB::connection('tenant')->getQueryLog());

    postedReceipt($this->supplier, [[shelfVariant('V-3'), 1, '3']]);
    DB::connection('tenant')->flushQueryLog();
    prices('?per_page=10')->assertOk()->assertJsonCount(3, 'data');

    expect(count(DB::connection('tenant')->getQueryLog()))->toBe($two)->and($two)->toBeLessThanOrEqual(12);
});
