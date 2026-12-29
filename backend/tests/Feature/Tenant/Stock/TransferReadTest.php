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
    $this->clerk = stockClerk(['products.view', 'stock.transfer', 'costs.view'], [$this->branch, $this->other, $this->third]);
    $this->actingAs($this->clerk, 'sanctum');
    $this->a = shelfVariant('V-1');
    $this->b = shelfVariant('V-2');
    stockUp($this->branch, $this->a, 20, '10');
    stockUp($this->branch, $this->b, 20, '5');
    stockUp($this->third, $this->a, 20, '10');
});

afterEach(fn () => expectStockConsistent());

/** MAADI → WH: one received, one cancelled, one on the way; NASR → MAADI on the way. */
function transferTraffic(): array
{
    $received = sentTransfer([[test()->a, 1]]);
    transferWrite("/{$received}/receive", from: test()->other)->assertOk();
    $cancelled = sentTransfer([[test()->a, 1]]);
    transferWrite("/{$cancelled}/cancel")->assertOk();
    $sent = sentTransfer([[test()->a, 2], [test()->b, 3]]);
    $incoming = transferWrite('', transferBody([[test()->a, 4]], test()->branch), test()->third)->assertCreated()->json('data.id');

    return compact('received', 'cancelled', 'sent', 'incoming');
}

it('lists the current branch\'s transfers, newest first, by direction and status', function () {
    $t = transferTraffic();

    $all = transferGet()->assertOk()->assertJsonPath('meta.total', 4);
    expect(array_column($all->json('data'), 'id'))->toBe([$t['incoming'], $t['sent'], $t['cancelled'], $t['received']]);

    $row = transferGet('?direction=out&status=sent')->assertOk()->assertJsonPath('meta.total', 1)->json('data.0');
    expect($row)->toMatchArray([
        'id' => $t['sent'], 'number' => 'TR-MAADI-2027-000003', 'status' => 'sent', 'lines_count' => 2, 'quantity' => 5,
    ])->and($row['to_branch']['code'])->toBe('WH')->and($row['sent_by']['id'])->toBe($this->clerk->id);

    expect(array_column(transferGet('?direction=in')->json('data'), 'id'))->toBe([$t['incoming']])
        ->and(array_column(transferGet('?direction=in', $this->other)->json('data'), 'id'))
        ->toBe([$t['sent'], $t['cancelled'], $t['received']])
        ->and(array_column(transferGet('?status=cancelled')->json('data'), 'id'))->toBe([$t['cancelled']]);

    expectCode(transferGet('?direction=sideways'), 'direction', 'in');
    expectCode(transferGet('?status=lost'), 'status', 'in');
});

it('shows a transfer to either branch, and to nobody else', function () {
    $t = transferTraffic();

    transferGet("/{$t['sent']}", $this->other)->assertOk()->assertJsonPath('data.lines.1.quantity', 3)
        ->assertJsonPath('data.lines.1.unit_cost', '5.0000')->assertJsonPath('data.value', '35.00');
    transferGet("/{$t['sent']}")->assertOk();
    $this->withoutHeader('X-Branch-Id')->getJson($this->tenantUrl("/api/stock/transfers/{$t['sent']}"))->assertOk();

    // Works in NASR alone: not a party to MAADI → WH.
    $this->actingAs(stockClerk(['products.view', 'stock.transfer'], [$this->third]), 'sanctum');
    transferGet("/{$t['sent']}", $this->third)->assertNotFound();
    transferGet("/{$t['incoming']}", $this->third)->assertOk();
});

it('leaves cost keys out without costs.view, and needs products.view or stock.transfer to read', function () {
    $t = transferTraffic();
    $this->actingAs(stockClerk(['stock.transfer'], [$this->branch, $this->other]), 'sanctum');

    $line = transferGet("/{$t['sent']}")->assertOk()->assertJsonMissingPath('data.value')->json('data.lines.0');
    expect($line)->not->toHaveKey('unit_cost');
    $sent = transferWrite('', transferBody([[$this->b, 1]]))->assertCreated();
    expect($sent->json('data'))->not->toHaveKey('value')->and($sent->json('data.lines.0'))->not->toHaveKey('unit_cost');
    transferGet()->assertOk();

    $this->actingAs(stockClerk(['stock.adjust'], [$this->branch]), 'sanctum');
    transferGet()->assertForbidden();
    transferGet("/{$t['sent']}")->assertForbidden();
});

it('shows what is on the way to the branch on its stock list', function () {
    stockUp($this->other, $this->a, 1, '10');
    transferTraffic();
    $more = sentTransfer([[$this->a, 5]]);

    $rows = collect(stockGet('/stock', $this->other)->assertOk()->json('data'))->keyBy('variant.sku');
    expect($rows['V-1']['in_transit'])->toBe(7)->and($rows['V-1']['quantity'])->toBe(2);

    transferWrite("/{$more}/receive", from: $this->other)->assertOk();
    $source = collect(stockGet('/stock')->json('data'))->keyBy('variant.sku');
    expect(collect(stockGet('/stock', $this->other)->json('data'))->keyBy('variant.sku')['V-1']['in_transit'])->toBe(2)
        // What MAADI sent is not on its way to MAADI; NASR's 4 are.
        ->and($source['V-1']['in_transit'])->toBe(4)
        ->and($source['V-2']['in_transit'])->toBe(0);
});

it('reads what is on the way in one query, however many rows', function () {
    transferTraffic();
    $count = function (): array {
        DB::connection('tenant')->enableQueryLog();
        DB::connection('tenant')->flushQueryLog();
        stockGet('/stock')->assertOk();
        $queries = DB::connection('tenant')->getQueryLog();
        DB::connection('tenant')->disableQueryLog();
        $transit = array_filter($queries, fn (array $q): bool => str_contains($q['query'], 'stock_transfer_lines'));

        return [count($transit), count($queries)];
    };

    // The whole page: branch, allowed branches, counts, kept count, page, its products, on the way = 7.
    expect($count())->toBe([1, 7]);
    stockUp($this->branch, shelfVariant('V-3'), 1, '1');
    expect($count())->toBe([1, 7]);
});

it('names the transfer as the source of its movements', function () {
    $t = transferTraffic();

    $rows = stockGet("/variants/{$this->a->id}/movements?branch_id={$this->other->id}", $this->other)->assertOk()->json('data');
    expect($rows[0]['type'])->toBe('transfer_in')
        ->and($rows[0]['source'])->toBe(['type' => 'stock_transfer', 'id' => $t['received'], 'number' => 'TR-MAADI-2027-000001',
            'date' => '2027-03-10']);

    $here = stockGet("/variants/{$this->a->id}/movements")->json('data');
    expect(array_column($here, 'type'))->toBe(['transfer_out', 'transfer_cancel', 'transfer_out', 'transfer_out', 'opening'])
        ->and(array_column(array_column($here, 'source'), 'number'))->toContain('TR-MAADI-2027-000002');
});

it('reads the list and a transfer in a fixed number of queries', function () {
    $t = transferTraffic();
    $count = function (string $path): int {
        DB::connection('tenant')->enableQueryLog();
        DB::connection('tenant')->flushQueryLog();
        transferGet($path)->assertOk();
        $n = count(DB::connection('tenant')->getQueryLog());
        DB::connection('tenant')->disableQueryLog();

        return $n;
    };
    $list = $count('');
    $show = $count("/{$t['sent']}");

    sentTransfer([[$this->a, 1], [$this->b, 1]]);
    $wide = sentTransfer([[$this->a, 1], [$this->b, 1]]);

    // List: branch, allowed branches, count, page (lines counted in SQL), from and to branches, senders = 7.
    // Show: branch, allowed branches (twice), transfer, from, to, sender, lines, variants, products = 10.
    expect($list)->toBe(7)->and($count(''))->toBe(7)
        ->and($show)->toBe(10)->and($count("/{$wide}"))->toBe(10);
});
