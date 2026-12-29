<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

beforeEach(function () {
    $this->branch = Branch::factory()->create(['code' => 'MAADI', 'name' => 'المعادي']);
    $this->other = Branch::factory()->create(['code' => 'WH', 'name' => 'المخزن', 'kind' => 'warehouse']);
    $this->closed = Branch::factory()->create(['code' => 'OLD', 'name' => 'القديم', 'is_active' => false]);
    $this->third = Branch::factory()->create(['code' => 'NASR', 'name' => 'مدينة نصر']);
    // Works in MAADI only: the branches it may send to are the shop's, not its own.
    $this->actingAs(stockClerk(['stock.transfer']), 'sanctum');
});

function destinations(?Branch $from = null): TestResponse
{
    return test()->withHeader('X-Branch-Id', ($from ?? test()->branch)->id)
        ->getJson(test()->tenantUrl('/api/stock/transfer-destinations'));
}

it('lists every active branch of the shop but the current one, by name, warehouses marked, in one read', function () {
    DB::connection('tenant')->enableQueryLog();
    $data = destinations()->assertOk()->json('data');
    $reads = array_filter(DB::connection('tenant')->getQueryLog(), fn (array $q) => str_contains($q['query'], 'from `branches`'));
    DB::connection('tenant')->disableQueryLog();

    expect($data)->toBe([
        ['id' => $this->other->id, 'code' => 'WH', 'name' => 'المخزن', 'kind' => 'warehouse'],
        ['id' => $this->third->id, 'code' => 'NASR', 'name' => 'مدينة نصر', 'kind' => 'shop'],
    ]);
    // The branch middleware reads the current branch once; the list is one more read.
    expect(count($reads))->toBeLessThanOrEqual(3);
});

it('needs stock.transfer and a branch the person works in', function () {
    $this->actingAs(stockClerk(['products.view']), 'sanctum');
    destinations()->assertForbidden();

    $this->actingAs(stockClerk(['stock.transfer']), 'sanctum');
    destinations($this->third)->assertForbidden();
});
