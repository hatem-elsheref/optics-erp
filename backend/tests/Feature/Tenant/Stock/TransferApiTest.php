<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Branches\Models\Branch;
use App\Modules\Stock\Models\StockMovement;
use Carbon\CarbonImmutable;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'maadi', 'name' => 'المعادي']);
    $this->other = Branch::factory()->create(['code' => 'WH', 'name' => 'المخزن', 'kind' => 'warehouse']);
    $this->clerk = stockClerk(['products.view', 'stock.transfer', 'costs.view'], [$this->branch, $this->other]);
    $this->actingAs($this->clerk, 'sanctum');
    $this->a = shelfVariant('V-1');
    $this->b = shelfVariant('V-2');
    stockUp($this->branch, $this->a, 10, '10');
    stockUp($this->branch, $this->b, 4, '7.5');
});

afterEach(fn () => expectStockConsistent());

/** @return list<array{string, int, string}> type, quantity and cost of each movement of a transfer, in order */
function transferMovements(string $id): array
{
    return StockMovement::query()->acrossBranches()->where('source_id', $id)->orderBy('occurred_at')->orderBy('id')->get()
        ->map(fn (StockMovement $m): array => [$m->type->value, $m->quantity, $m->unit_cost, $m->branch_id])->all();
}

it('sends: takes the goods out of the source at its average, numbered under the source', function () {
    $response = transferWrite('', transferBody([[$this->a, 3], [$this->b, 4]], extra: ['note' => 'للفرع']))->assertCreated()
        ->assertJsonPath('data.number', 'TR-MAADI-2027-000001')
        ->assertJsonPath('data.status', 'sent')
        ->assertJsonPath('data.from_branch', ['id' => $this->branch->id, 'name' => 'المعادي', 'code' => 'MAADI'])
        ->assertJsonPath('data.to_branch.code', 'WH')
        ->assertJsonPath('data.note', 'للفرع')
        ->assertJsonPath('data.sent_by', ['id' => $this->clerk->id, 'name' => $this->clerk->name])
        ->assertJsonPath('data.received_at', null)
        ->assertJsonPath('data.lines.0.variant.sku', 'V-1')
        ->assertJsonPath('data.lines.0.quantity', 3)
        ->assertJsonPath('data.lines.0.unit_cost', '10.0000')
        ->assertJsonPath('data.lines.1.unit_cost', '7.5000')
        ->assertJsonPath('data.value', '60.00');
    $id = $response->json('data.id');

    expect(levelAt($this->branch, $this->a))->quantity->toBe(7)->avg_cost->toBe('10.0000')
        ->and(levelAt($this->branch, $this->b)->quantity)->toBe(0)
        // In transit it belongs to neither branch.
        ->and(levelAt($this->other, $this->a))->toBeNull()
        ->and(transferMovements($id))->toBe([
            ['transfer_out', -3, '10.0000', $this->branch->id],
            ['transfer_out', -4, '7.5000', $this->branch->id],
        ]);

    $audit = AuditEvent::query()->where('event', 'stock.transfer_sent')->sole();
    expect($audit->data)->toEqual(['number' => 'TR-MAADI-2027-000001', 'to_branch_id' => $this->other->id, 'lines' => 2, 'quantity' => 7])
        ->and([$audit->subject_type, $audit->subject_id, $audit->branch_id])->toBe(['stock_transfer', $id, $this->branch->id])
        ->and($audit->branch_ids)->toEqualCanonicalizing([$this->branch->id, $this->other->id]);
});

it('numbers by the sending day in Cairo', function () {
    $this->travelTo(CarbonImmutable::parse('2027-12-31 23:30:00', 'UTC'));

    transferWrite('', transferBody([[$this->a, 1]]))->assertCreated()->assertJsonPath('data.number', 'TR-MAADI-2028-000001');
});

it('receives at the destination at the carried cost, weighed into its average', function () {
    stockUp($this->other, $this->a, 2, '20');
    $id = sentTransfer([[$this->a, 3]]);

    transferWrite("/{$id}/receive", from: $this->other)->assertOk()
        ->assertJsonPath('data.status', 'received')
        ->assertJsonPath('data.received_by.id', $this->clerk->id)
        ->assertJsonPath('data.received_at', now()->toIso8601String());

    // (2 × 20 + 3 × 10) / 5
    expect(levelAt($this->other, $this->a))->quantity->toBe(5)->avg_cost->toBe('14.0000')
        ->and(levelAt($this->branch, $this->a)->quantity)->toBe(7)
        ->and(transferMovements($id)[1])->toBe(['transfer_in', 3, '10.0000', $this->other->id]);

    $audit = AuditEvent::query()->where('event', 'stock.transfer_received')->sole();
    expect($audit->data)
        ->toEqual(['number' => 'TR-MAADI-2027-000001', 'from_branch_id' => $this->branch->id, 'lines' => 1, 'quantity' => 3])
        ->and($audit->branch_id)->toBe($this->other->id)
        ->and($audit->branch_ids)->toEqualCanonicalizing([$this->branch->id, $this->other->id]);
});

it('receives an item archived while it was on the way', function () {
    $id = sentTransfer([[$this->a, 2], [$this->b, 1]]);
    $this->a->update(['archived_at' => now()]);
    $this->b->product->update(['archived_at' => now()]);

    transferWrite("/{$id}/receive", from: $this->other)->assertOk();

    expect(levelAt($this->other, $this->a)->quantity)->toBe(2)->and(levelAt($this->other, $this->b)->quantity)->toBe(1);
});

it('cancels at the source: the goods come back at their carried cost', function () {
    $id = sentTransfer([[$this->a, 4]]);
    // Meanwhile the source took more in at another cost: the 4 coming back are weighed in at 10.
    stockUp($this->branch, $this->a, 6, '20');
    $this->a->update(['archived_at' => now()]);

    transferWrite("/{$id}/cancel")->assertOk()
        ->assertJsonPath('data.status', 'cancelled')
        ->assertJsonPath('data.cancelled_by.id', $this->clerk->id);

    // 6 at 10 left, then 6 at 20 (avg 15), then 4 back at 10: (12 × 15 + 40) / 16 = 13.75
    expect(levelAt($this->branch, $this->a))->quantity->toBe(16)->avg_cost->toBe('13.7500')
        ->and(levelAt($this->other, $this->a))->toBeNull()
        ->and(transferMovements($id)[1])->toBe(['transfer_cancel', 4, '10.0000', $this->branch->id])
        ->and(AuditEvent::query()->where('event', 'stock.transfer_cancelled')->sole()->data)
        ->toEqual(['number' => 'TR-MAADI-2027-000001', 'to_branch_id' => $this->other->id, 'lines' => 1, 'quantity' => 4]);
});

it('takes a step only while the goods are on the way', function () {
    $received = sentTransfer([[$this->a, 1]]);
    transferWrite("/{$received}/receive", from: $this->other)->assertOk();
    $cancelled = sentTransfer([[$this->a, 1]]);
    transferWrite("/{$cancelled}/cancel")->assertOk();

    expectCode(transferWrite("/{$received}/receive", from: $this->other), 'transfer', 'not_in_transit');
    expectCode(transferWrite("/{$received}/cancel"), 'transfer', 'not_in_transit');
    expectCode(transferWrite("/{$cancelled}/receive", from: $this->other), 'transfer', 'not_in_transit');
    expectCode(transferWrite("/{$cancelled}/cancel"), 'transfer', 'not_in_transit');

    expect(levelAt($this->branch, $this->a)->quantity)->toBe(9)->and(levelAt($this->other, $this->a)->quantity)->toBe(1);
});

it('receives only at the destination and cancels only at the source', function () {
    $id = sentTransfer([[$this->a, 1]]);

    transferWrite("/{$id}/receive")->assertNotFound();
    transferWrite("/{$id}/cancel", from: $this->other)->assertNotFound();

    // Someone who cannot work in the destination cannot name it, and from their own branch finds nothing to receive.
    $this->actingAs(stockClerk(['products.view', 'stock.transfer']), 'sanctum');
    transferWrite("/{$id}/receive", from: $this->other)->assertForbidden()->assertJsonPath('errors.branch.0.code', 'branch_forbidden');
    transferWrite("/{$id}/receive")->assertNotFound();

    expect(levelAt($this->other, $this->a))->toBeNull();
});

it('refuses a send to the same branch, an inactive or unknown one, and more than the source holds', function () {
    expectCode(transferWrite('', transferBody([[$this->a, 1]], $this->branch)), 'to_branch_id', 'same_branch');
    $closed = Branch::factory()->create(['is_active' => false]);
    expectCode(transferWrite('', transferBody([[$this->a, 1]], $closed)), 'to_branch_id', 'branch_inactive');
    expectCode(transferWrite('', ['to_branch_id' => str_repeat('0', 26), 'lines' => []]), 'to_branch_id', 'exists');
    expectCode(transferWrite('', transferBody([])), 'lines', 'required');

    $response = transferWrite('', transferBody([[$this->a, 2], [$this->b, 5]]));
    expectCode($response, 'lines.1.quantity', 'stock_insufficient');
    expect($response->json('errors')['lines.1.quantity'][0]['params'])->toBe(['available' => 4]);

    expectCode(transferWrite('', transferBody([[$this->a, 1], [$this->a, 1]])), 'lines.1.variant_id', 'distinct');
    expectCode(transferWrite('', transferBody([[$this->a, 0]])), 'lines.0.quantity', 'min');

    expect(levelAt($this->branch, $this->a)->quantity)->toBe(10)
        ->and(AuditEvent::query()->where('event', 'like', 'stock.transfer%')->count())->toBe(0)
        ->and(StockMovement::query()->acrossBranches()->where('type', 'transfer_out')->count())->toBe(0);
});

it('needs stock.transfer to send, receive or cancel', function () {
    $id = sentTransfer([[$this->a, 1]]);
    $this->actingAs(stockClerk(['products.view', 'stock.adjust', 'costs.view'], [$this->branch, $this->other]), 'sanctum');

    transferWrite('', transferBody([[$this->a, 1]]))->assertForbidden();
    transferWrite("/{$id}/receive", from: $this->other)->assertForbidden();
    transferWrite("/{$id}/cancel")->assertForbidden();
});
