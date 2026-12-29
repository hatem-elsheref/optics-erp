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
    $this->other = Branch::factory()->create(['code' => 'NASR']);
    $this->clerk = receiptClerk(['suppliers.view', 'purchases.manage', 'products.view']);
    $this->clerk->branches()->attach($this->other->id);
    $this->actingAs($this->clerk, 'sanctum');
    $this->supplier = Supplier::factory()->create();
    $this->a = shelfVariant('V-1');
    $this->b = shelfVariant('V-2');
});

function purchases(string $query = ''): TestResponse
{
    return test()->getJson(test()->tenantUrl('/api/suppliers/'.test()->supplier->id.'/purchases'.$query));
}

/**
 * January: a × 3 at 10 and b × 1 at 5, less 1.00 (value 34.00). March, other branch: a × 2 at 12. Also a draft, a voided
 * receipt and another supplier's, none of which count.
 */
function history(): void
{
    $january = ['received_on' => '2027-01-15', 'discount' => '1', 'tax' => '7'];
    postedReceipt(test()->supplier, [[test()->a, 3, '10'], [test()->b, 1, '5']], $january);
    $main = test()->branch;
    test()->branch = test()->other;
    postedReceipt(test()->supplier, [[test()->a, 2, '12']], ['received_on' => '2027-03-02']);
    test()->branch = $main;
    draftReceipt(test()->supplier, [[test()->a, 9, '99']]);
    $void = postedReceipt(test()->supplier, [[test()->a, 4, '50']], ['received_on' => '2027-03-09']);
    receiptWrite('POST', "/{$void}/void", ['reason' => 'x'])->assertOk();
    postedReceipt(Supplier::factory()->create(), [[test()->a, 1, '1']]);
}

it('totals posted receipts per month, after the discount and without tax, newest month first', function () {
    history();

    purchases()->assertOk()->assertJsonPath('meta.total', 2)->assertJsonPath('data', [
        ['month' => '2027-03', 'receipts' => 1, 'quantity' => 2, 'value' => '24.00'],
        ['month' => '2027-01', 'receipts' => 1, 'quantity' => 4, 'value' => '34.00'],
    ]);
    purchases('?group=month&from=2027-01-16&to=2027-03-02')->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.month', '2027-03');
});

it('totals them per item with the last price invoiced and its date', function () {
    history();

    $rows = purchases('?group=item')->assertOk()->assertJsonPath('meta.total', 2)->json('data');

    expect($rows[0]['variant']['id'])->toBe($this->a->id)
        ->and($rows[0]['variant']['sku'])->toBe($this->a->sku)
        ->and($rows[0]['product']['name'])->toBe($this->a->product->name)
        ->and($rows[0])->toMatchArray(['quantity' => 5, 'last_unit_cost' => '12.0000', 'last_received_on' => '2027-03-02'])
        ->and($rows[1]['variant']['id'])->toBe($this->b->id)
        ->and($rows[1])->toMatchArray(['quantity' => 1, 'last_unit_cost' => '5.0000', 'last_received_on' => '2027-01-15'])
        // What the two cost after the discount adds up to what was bought, to the piaster.
        ->and(bcadd($rows[0]['value'], $rows[1]['value'], 2))->toBe('58.00');

    purchases('?group=item&to=2027-01-31')->assertJsonPath('data.0.quantity', 3)->assertJsonPath('data.0.last_unit_cost', '10.0000');
});

it('leaves returns out: the history is what was received', function () {
    $receipt = postedReceipt($this->supplier, [[$this->a, 3, '10']]);
    returnWrite(returnBody($this->supplier, [[$this->a, 2]], ['goods_receipt_id' => $receipt]))->assertCreated();

    purchases()->assertJsonPath('data.0.quantity', 3)->assertJsonPath('data.0.value', '30.00');
});

it('leaves cost keys out without costs.view or purchases.manage, and needs suppliers.view', function () {
    history();
    $this->actingAs(supplierClerk(['suppliers.view']), 'sanctum');

    expect(array_keys(purchases()->assertOk()->json('data.0')))->toBe(['month', 'receipts', 'quantity']);
    expect(array_keys(purchases('?group=item')->assertOk()->json('data.0')))->toBe(['variant', 'product', 'quantity', 'last_received_on']);

    $this->actingAs(supplierClerk(['suppliers.view', 'costs.view']), 'sanctum');
    purchases()->assertJsonPath('data.0.value', '24.00');
    purchases('?group=item')->assertJsonPath('data.0.last_unit_cost', '12.0000');

    $this->actingAs(supplierClerk(['purchases.manage']), 'sanctum');
    purchases()->assertForbidden();

    $this->actingAs($this->clerk, 'sanctum');
    expectCode(purchases('?group=week'), 'group', 'in');
});

it('reads both groupings in a fixed number of queries', function (string $group) {
    postedReceipt($this->supplier, [[$this->a, 1, '1']], ['received_on' => '2027-01-01']);
    DB::connection('tenant')->enableQueryLog();
    DB::connection('tenant')->flushQueryLog();
    purchases("?group={$group}")->assertOk();
    $few = count(DB::connection('tenant')->getQueryLog());

    postedReceipt($this->supplier, [[$this->b, 1, '2'], [$this->a, 1, '3']]);
    DB::connection('tenant')->flushQueryLog();
    purchases("?group={$group}")->assertOk()->assertJsonCount(2, 'data');

    expect(count(DB::connection('tenant')->getQueryLog()))->toBe($few)->and($few)->toBeLessThanOrEqual(12);
})->with(['month', 'item']);

it('does not read the last costs for someone without a right to costs', function () {
    postedReceipt($this->supplier, [[$this->a, 1, '1'], [$this->b, 1, '2']]);
    /** @return array{int, int} all queries, and those ranking the last costs */
    $count = function (): array {
        DB::connection('tenant')->enableQueryLog();
        DB::connection('tenant')->flushQueryLog();
        purchases('?group=item')->assertOk()->assertJsonCount(2, 'data');
        $queries = DB::connection('tenant')->getQueryLog();
        DB::connection('tenant')->disableQueryLog();

        return [count($queries), count(array_filter($queries, fn (array $query): bool => str_contains($query['query'], 'row_number()')))];
    };

    // Two people made the same way, one of them allowed to see costs.
    $this->actingAs(supplierClerk(['suppliers.view', 'purchases.manage']), 'sanctum');
    [$with, $ranked] = $count();
    $this->actingAs(supplierClerk(['suppliers.view']), 'sanctum');
    [$without, $none] = $count();

    expect($ranked)->toBe(1)->and($none)->toBe(0)->and($without)->toBe($with - 1);
});
