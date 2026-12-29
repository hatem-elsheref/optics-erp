<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Branches\Models\Branch;
use App\Modules\Stock\Enums\MovementType;
use App\Modules\Suppliers\Models\Supplier;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI', 'name' => 'المعادي']);
    $this->actingAs(receiptClerk(), 'sanctum');
    $this->supplier = Supplier::factory()->create();
    $this->a = shelfVariant('V-1');
    $this->b = shelfVariant('V-2');
    $this->c = shelfVariant('V-3');
});

afterEach(function () {
    expectStockConsistent();
    expectLedgerConsistent();
    expectAllocationsConsistent();
});

it('posts: number, stock at the discounted cost, balance, last prices, audit', function () {
    stockUp($this->branch, $this->a, 2, '10');
    $id = draftReceipt($this->supplier, [[$this->a, 7, '13.37'], [$this->b, 3, '9.99'], [$this->c, 11, '0.73']], [
        'discount' => '10.00', 'tax' => '17.02',
    ]);

    $response = receiptWrite('POST', "/{$id}/post")->assertOk()
        ->assertJsonPath('data.number', 'GRN-MAADI-2027-000001')
        ->assertJsonPath('data.status', 'posted')
        ->assertJsonPath('data.payment_status', 'unpaid')
        ->assertJsonPath('data.subtotal', '131.59')
        ->assertJsonPath('data.total', '138.61')
        ->assertJsonPath('data.left', '138.61');

    expect($response->json('data.posted_by.id'))->not->toBeNull()
        ->and($response->json('data.posted_at'))->not->toBeNull();

    // Review Focus 3: what went on the shelves is worth exactly the subtotal less the discount. The largest line (a)
    // comes in as 6 units and one odd unit.
    $movements = DB::table('stock_movements')->where('source_id', $id)->orderBy('id')->get();
    expect($movements)->toHaveCount(4)
        ->and($movements->pluck('quantity')->all())->toBe([6, 1, 3, 11])
        ->and($movements->pluck('type')->unique()->all())->toBe([MovementType::Receipt->value])
        ->and($movements->pluck('source_type')->unique()->all())->toBe(['goods_receipt'])
        ->and(movementsValue($movements))->toBe('121.5900')
        ->and($response->json('data.lines.0.net_unit_cost'))->toBe($movements[0]->unit_cost)
        ->and($response->json('data.lines.0.net_odd_unit_cost'))->toBe($movements[1]->unit_cost)
        ->and($response->json('data.lines.1.net_odd_unit_cost'))->toBeNull();

    // The average weighs the old 2 at 10 with the new 7 at their discounted cost (rounded at each move).
    $expected = bcdiv(bcadd('20', movementsValue($movements->take(2)), 4), '9', 4);
    expect(levelAt($this->branch, $this->a))->quantity->toBe(9)
        ->and(bcsub(levelAt($this->branch, $this->a)->avg_cost, $expected, 4))->toBeIn(['-0.0001', '0.0000', '0.0001'])
        ->and(levelAt($this->branch, $this->b))->quantity->toBe(3);

    expect($this->supplier->fresh()->balance)->toBe('138.61')
        ->and(DB::table('supplier_ledger')->where('source_id', $id)->value('type'))->toBe('receipt')
        ->and(DB::table('supplier_ledger')->where('source_id', $id)->value('source_type'))->toBe('goods_receipt')
        ->and(DB::table('supplier_ledger')->where('source_id', $id)->value('branch_id'))->toBe($this->branch->id);

    $prices = DB::table('supplier_variant_prices')->where('supplier_id', $this->supplier->id)->pluck('last_unit_cost', 'variant_id');
    expect($prices[$this->a->id])->toBe('13.3700')->and($prices[$this->c->id])->toBe('0.7300');

    $audit = AuditEvent::query()->where('event', 'receipt.posted')->sole();
    expect($audit->data)->toMatchArray(['number' => 'GRN-MAADI-2027-000001', 'total' => '138.61', 'lines' => 3])
        ->and($audit->amount_minor)->toBe(13861);
});

it('numbers by the year of the receipt date', function () {
    $id = draftReceipt($this->supplier, [[$this->a, 1, '5']], ['received_on' => '2026-12-30']);

    receiptWrite('POST', "/{$id}/post")->assertJsonPath('data.number', 'GRN-MAADI-2026-000001');
});

it('keeps the newer last price when an older receipt is posted later', function () {
    $new = draftReceipt($this->supplier, [[$this->a, 1, '20']], ['received_on' => '2027-03-09']);
    $old = draftReceipt($this->supplier, [[$this->a, 1, '15']], ['received_on' => '2027-02-01']);
    receiptWrite('POST', "/{$new}/post")->assertOk();
    receiptWrite('POST', "/{$old}/post")->assertOk();

    $row = DB::table('supplier_variant_prices')->where('variant_id', $this->a->id)->first();
    expect($row->last_unit_cost)->toBe('20.0000')->and($row->last_received_on)->toBe('2027-03-09');
});

it('refuses an archived variant on its line, an ordered lens and an archived supplier', function () {
    // Line 0 comes in as two moves (an odd unit), so the refused move is the third: still named by its line.
    $id = draftReceipt($this->supplier, [[$this->a, 7, '3'], [$this->b, 1, '5']], ['discount' => '1.00']);
    $this->b->forceFill(['archived_at' => now()])->save();
    expectCode(receiptWrite('POST', "/{$id}/post"), 'lines.1.variant_id', 'variant_archived');

    $ordered = shelfVariant('V-9', ['kind' => 'spectacle_lens', 'stock_mode' => 'ordered']);
    $lens = draftReceipt($this->supplier, [[$ordered, 2, '5']]);
    expectCode(receiptWrite('POST', "/{$lens}/post"), 'lines.0.variant_id', 'product_ordered_no_stock');

    $fine = draftReceipt($this->supplier, [[$this->a, 1, '5']]);
    $this->supplier->forceFill(['archived_at' => now()])->save();
    expectCode(receiptWrite('POST', "/{$fine}/post"), 'supplier_id', 'supplier_archived');

    expect(DB::table('goods_receipts')->where('status', 'draft')->count())->toBe(3)
        ->and(DB::table('goods_receipts')->whereNotNull('number')->count())->toBe(0)
        ->and(DB::table('stock_movements')->count())->toBe(0)
        ->and(DB::table('supplier_ledger')->count())->toBe(0);
});

it('posts into a warehouse too', function () {
    $this->branch->forceFill(['kind' => 'warehouse'])->save();
    $id = draftReceipt($this->supplier, [[$this->a, 4, '5']]);

    receiptWrite('POST', "/{$id}/post")->assertOk();
    expect(levelAt($this->branch, $this->a)->quantity)->toBe(4);
});

it('allocates an earlier unallocated payment to the receipt it posts', function () {
    $older = unallocatedPayment($this->supplier, '30.00', '2027-01-05');
    $newer = unallocatedPayment($this->supplier, '50.00', '2027-02-05');
    $first = draftReceipt($this->supplier, [[$this->a, 4, '10']]);

    receiptWrite('POST', "/{$first}/post")->assertOk()
        ->assertJsonPath('data.paid', '40.00')
        ->assertJsonPath('data.left', '0.00')
        ->assertJsonPath('data.payment_status', 'paid');

    // Oldest payment first: all 30 of it, then 10 of the newer one.
    $allocations = DB::table('supplier_payment_allocations')->where('goods_receipt_id', $first)->pluck('amount', 'payment_id');
    expect($allocations[$older])->toBe('30.00')->and($allocations[$newer])->toBe('10.00');

    $second = draftReceipt($this->supplier, [[$this->b, 10, '10']]);
    receiptWrite('POST', "/{$second}/post")->assertOk()
        ->assertJsonPath('data.paid', '40.00')
        ->assertJsonPath('data.payment_status', 'partial');

    expect($this->supplier->fresh()->balance)->toBe('60.00');
});

it('posts a free receipt without a ledger entry', function () {
    $id = draftReceipt($this->supplier, [[$this->a, 2, '0']]);

    receiptWrite('POST', "/{$id}/post")->assertOk()->assertJsonPath('data.payment_status', 'paid');
    expect(DB::table('supplier_ledger')->count())->toBe(0)->and(levelAt($this->branch, $this->a)->quantity)->toBe(2);
});

it('names the receipt on the variant\'s movements', function () {
    $id = draftReceipt($this->supplier, [[$this->a, 2, '5']], ['received_on' => '2027-03-01']);
    receiptWrite('POST', "/{$id}/post")->assertOk();

    stockGet("/variants/{$this->a->id}/movements")->assertOk()
        ->assertJsonPath('data.0.type', 'receipt')
        ->assertJsonPath('data.0.source.type', 'goods_receipt')
        ->assertJsonPath('data.0.source.id', $id)
        ->assertJsonPath('data.0.source.number', 'GRN-MAADI-2027-000001')
        ->assertJsonPath('data.0.source.date', '2027-03-01');
});

it('answers 409 try_again when the draft changed supplier between the first read and the locks', function () {
    $other = Supplier::factory()->create();
    $id = draftReceipt($this->supplier, [[$this->a, 2, '5']]);
    $edited = false;

    // Right after the sequence is taken (the first lock), the draft is moved to another supplier, as a save would.
    DB::listen(function ($query) use (&$edited, $id, $other) {
        if (! $edited && str_contains($query->sql, 'document_sequences')) {
            $edited = true;
            DB::table('goods_receipts')->where('id', $id)->update(['supplier_id' => $other->id]);
        }
    });

    receiptWrite('POST', "/{$id}/post")->assertStatus(409)->assertJsonPath('errors.receipt.0.code', 'try_again');
    expect($edited)->toBeTrue()
        ->and(DB::table('goods_receipts')->where('id', $id)->first(['status', 'supplier_id', 'number']))
        ->toEqual((object) ['status' => 'draft', 'supplier_id' => $this->supplier->id, 'number' => null])
        ->and(DB::table('stock_movements')->where('source_id', $id)->count())->toBe(0);
});
