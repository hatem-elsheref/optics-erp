<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'CCC']);
    $this->manager = cashier(['cash.operate', 'cash.view_all']);

    // Twelve shifts by three people, each with movements; the last stays open.
    foreach (range(1, 12) as $i) {
        $id = openShiftAs(cashier(), '100.00');
        cashIn('10.00');
        cashOut('expense', '5.00')->assertCreated();
        cashIn('7.50');

        if ($i < 12) {
            cashWrite("/shifts/{$id}/close", ['counted_cash' => '112.50'])->assertOk();
        }

        $this->last = $id;
    }

    $this->actingAs($this->manager, 'sanctum');
    cashGet('/shifts/current')->assertOk(); // loads the reader's role
});

/** @param  Closure(): TestResponse  $request */
function cashQueries(Closure $request): int
{
    DB::connection('tenant')->flushQueryLog();
    DB::connection('tenant')->enableQueryLog();
    $request()->assertOk();
    $count = count(DB::connection('tenant')->getQueryLog());
    DB::connection('tenant')->disableQueryLog();

    return $count;
}

// Each read starts with the branch middleware's two (the branch, the reader's branches).
it('lists a page of shifts in a fixed number of queries', function () {
    // count, page, branch, holders, closers
    expect(cashQueries(fn () => cashGet('/shifts?per_page=25')->assertJsonCount(12, 'data')))->toBe(7);
});

it('shows the current shift in a fixed number of queries', function () {
    // shift, branch, holder (no closer while open)
    expect(cashQueries(fn () => cashGet('/shifts/current')->assertJsonPath('data.id', $this->last)))->toBe(5);
});

it('shows a shift report in a fixed number of queries', function () {
    // shift, branch, holder, movements, their people
    expect(cashQueries(fn () => cashGet("/shifts/{$this->last}")->assertJsonCount(3, 'data.movements')))->toBe(7);
});
