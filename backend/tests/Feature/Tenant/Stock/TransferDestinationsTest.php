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
    DB::connection('tenant')->flushQueryLog();
    DB::connection('tenant')->enableQueryLog();
    $data = destinations()->assertOk()->json('data');
    $log = DB::connection('tenant')->getQueryLog();
    DB::connection('tenant')->disableQueryLog();

    expect($data)->toBe([
        ['id' => $this->other->id, 'code' => 'WH', 'name' => 'المخزن', 'kind' => 'warehouse'],
        ['id' => $this->third->id, 'code' => 'NASR', 'name' => 'مدينة نصر', 'kind' => 'shop'],
    ]);
    // The current branch, the role, the person's branches (middleware), then the list: 4, whatever the shop's size.
    expect(count($log))->toBe(4);
});

it('needs stock.transfer and a branch the person works in', function () {
    $this->actingAs(stockClerk(['products.view']), 'sanctum');
    destinations()->assertForbidden();

    $this->actingAs(stockClerk(['stock.transfer']), 'sanctum');
    destinations($this->third)->assertForbidden();
});
