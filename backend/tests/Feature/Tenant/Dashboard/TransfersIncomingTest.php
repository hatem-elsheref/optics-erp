<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI']);
    $this->other = Branch::factory()->create(['code' => 'WH']);
    $this->third = Branch::factory()->create(['code' => 'NASR']);
    $this->clerk = stockClerk(['products.view', 'stock.transfer'], [$this->branch, $this->other, $this->third]);
    $this->actingAs($this->clerk, 'sanctum');
    $this->a = shelfVariant('V-1');
    stockUp($this->branch, $this->a, 20, '10');
    stockUp($this->third, $this->a, 20, '10');
});

function dashboardIn(?Branch $branch): array
{
    $request = $branch === null ? test()->flushHeaders() : test()->withHeader('X-Branch-Id', $branch->id);

    return $request->getJson(test()->tenantUrl('/api/dashboard'))->assertOk()->json('data');
}

it('counts the transfers still on their way to each branch the reader may work in, in one read', function () {
    // MAADI → WH: one received, one cancelled, two on the way; NASR → MAADI: one on the way.
    $received = sentTransfer([[$this->a, 1]]);
    transferWrite("/{$received}/receive", from: $this->other)->assertOk();
    $cancelled = sentTransfer([[$this->a, 1]]);
    transferWrite("/{$cancelled}/cancel")->assertOk();
    sentTransfer([[$this->a, 1]]);
    sentTransfer([[$this->a, 2]]);
    transferWrite('', transferBody([[$this->a, 4]], $this->branch), $this->third)->assertCreated();

    DB::connection('tenant')->enableQueryLog();
    $data = dashboardIn($this->other);
    $reads = array_filter(DB::connection('tenant')->getQueryLog(), fn (array $q) => str_contains($q['query'], 'stock_transfers'));
    DB::connection('tenant')->disableQueryLog();

    $expected = [$this->branch->id => 1, $this->other->id => 2, $this->third->id => 0];
    ksort($expected);
    $counts = $data['transfers_incoming_by_branch'];
    ksort($counts);
    expect($counts)->toBe($expected)->and($data['transfers_incoming'])->toBe(2)->and($reads)->toHaveCount(1)
        ->and(dashboardIn($this->branch)['transfers_incoming'])->toBe(1)
        ->and(dashboardIn($this->third)['transfers_incoming'])->toBe(0);
});

it('counts only the branches the reader may work in, and needs no branch header', function () {
    sentTransfer([[$this->a, 1]]);
    $this->actingAs(stockClerk(['stock.transfer'], [$this->other]), 'sanctum');

    $data = dashboardIn(null);
    expect($data['transfers_incoming_by_branch'])->toBe([$this->other->id => 1])
        ->and($data)->not->toHaveKey('transfers_incoming');
});

it('is left out without stock.transfer', function () {
    sentTransfer([[$this->a, 1]]);
    $this->actingAs(stockClerk(['products.view'], [$this->branch, $this->other]), 'sanctum');

    expect(dashboardIn($this->other))->not->toHaveKey('transfers_incoming')
        ->not->toHaveKey('transfers_incoming_by_branch');
});
