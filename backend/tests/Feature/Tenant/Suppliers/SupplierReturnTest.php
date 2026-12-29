<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Branches\Models\Branch;
use App\Modules\Stock\Actions\MoveStock;
use App\Modules\Stock\Data\Move;
use App\Modules\Stock\Enums\MovementType;
use App\Modules\Suppliers\Models\Supplier;
use App\Shared\Branching\CurrentBranch;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI']);
    $this->actingAs(receiptClerk(['suppliers.view', 'purchases.manage', 'products.view', 'supplier_payments.create']), 'sanctum');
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

/** Σ value of a document's stock movements, exactly. */
function sourceValue(string $id, string $type): string
{
    return movementsValue(DB::table('stock_movements')->where(['source_id' => $id, 'type' => $type])->get());
}

it('returns a whole receipt: stock value and balance exactly back to before it, tax in proportion', function () {
    $id = postedReceipt($this->supplier, [[$this->a, 7, '13.37'], [$this->b, 3, '9.99'], [$this->c, 11, '0.73']],
        ['discount' => '10.00', 'tax' => '5.00']);
    expect($this->supplier->fresh()->balance)->toBe('126.59');

    $response = returnWrite(returnBody($this->supplier, [[$this->a, 7], [$this->b, 3], [$this->c, 11]], ['goods_receipt_id' => $id]))
        ->assertCreated()
        ->assertJsonPath('data.number', 'SR-MAADI-2027-000001')
        ->assertJsonPath('data.total', '126.59')
        ->assertJsonPath('data.value', '121.5900')
        ->assertJsonPath('data.goods_receipt.id', $id);

    $returnId = $response->json('data.id');
    expect($this->supplier->fresh()->balance)->toBe('0.00')
        ->and(sourceValue($returnId, 'supplier_return'))->toBe('121.5900')
        ->and(levelAt($this->branch, $this->a)->quantity + levelAt($this->branch, $this->b)->quantity
            + levelAt($this->branch, $this->c)->quantity)->toBe(0)
        ->and(DB::table('supplier_ledger')->where(['source_id' => $returnId, 'type' => 'return'])->value('amount'))->toBe('-126.59');

    receiptGet("/{$id}")->assertJsonPath('data.returned', '126.59')->assertJsonPath('data.left', '0.00')
        ->assertJsonPath('data.payment_status', 'paid');
    expect(receiptGet('?payment_status=paid')->json('meta.total'))->toBe(1)
        ->and(receiptGet('?payment_status=unpaid,partial')->json('meta.total'))->toBe(0);

    $audit = AuditEvent::query()->where('event', 'supplier_return.created')->sole();
    expect($audit->data)->toMatchArray(['number' => 'SR-MAADI-2027-000001', 'goods_receipt_id' => $id, 'total' => '126.59'])
        ->and($audit->amount_minor)->toBe(12659);
});

it('returns part, then the rest: each at the receipt cost with its tax share, adding up to the total', function () {
    $id = postedReceipt($this->supplier, [[$this->a, 10, '10']], ['tax' => '14.00']);

    returnWrite(returnBody($this->supplier, [[$this->a, 3]], ['goods_receipt_id' => $id]))->assertCreated()
        ->assertJsonPath('data.total', '34.20')
        ->assertJsonPath('data.tax', null);
    expect($this->supplier->fresh()->balance)->toBe('79.80');
    receiptGet("/{$id}")->assertJsonPath('data.left', '79.80')->assertJsonPath('data.payment_status', 'unpaid');

    returnWrite(returnBody($this->supplier, [[$this->a, 7]], ['goods_receipt_id' => $id]))->assertCreated()
        ->assertJsonPath('data.total', '79.80');
    expect($this->supplier->fresh()->balance)->toBe('0.00')->and(levelAt($this->branch, $this->a)->quantity)->toBe(0);
});

it('takes a line\'s odd unit last, so the last unit back carries exactly what the spread left', function () {
    $id = postedReceipt($this->supplier, [[$this->a, 1000, '1.2345']], ['discount' => '0.07']);

    $first = returnWrite(returnBody($this->supplier, [[$this->a, 999]], ['goods_receipt_id' => $id]))->assertCreated();
    expect(DB::table('stock_movements')->where('source_id', $first->json('data.id'))->get(['quantity', 'unit_cost'])
        ->map(fn ($m) => [$m->quantity, $m->unit_cost])->all())->toBe([[-999, '1.2344']])
        ->and($first->json('data.total'))->toBe('1233.17');

    $last = returnWrite(returnBody($this->supplier, [[$this->a, 1]], ['goods_receipt_id' => $id]))->assertCreated();
    expect(DB::table('stock_movements')->where('source_id', $last->json('data.id'))->get(['quantity', 'unit_cost'])
        ->map(fn ($m) => [$m->quantity, $m->unit_cost])->all())->toBe([[-1, '1.2644']])
        ->and($last->json('data.total'))->toBe('1.26')
        ->and($this->supplier->fresh()->balance)->toBe('0.00')
        ->and(bcadd(sourceValue($first->json('data.id'), 'supplier_return'), sourceValue($last->json('data.id'), 'supplier_return'), 4))
        ->toBe(sourceValue($id, 'receipt'));
});

it('takes the regular units and the odd one in the same return when it empties the line', function () {
    $id = postedReceipt($this->supplier, [[$this->a, 1000, '1.2345']], ['discount' => '0.07']);

    $response = returnWrite(returnBody($this->supplier, [[$this->a, 1000]], ['goods_receipt_id' => $id]))->assertCreated()
        ->assertJsonPath('data.total', '1234.43')
        ->assertJsonPath('data.lines.0.quantity', 1000)
        ->assertJsonPath('data.lines.0.unit_cost', '1.2344')
        ->assertJsonPath('data.lines.0.odd_unit_cost', '1.2644');

    expect(sourceValue($response->json('data.id'), 'supplier_return'))->toBe('1234.4300');
});

it('refuses more than is left to return: return_exceeds_receipt with what is available', function () {
    $id = postedReceipt($this->supplier, [[$this->a, 5, '10'], [$this->b, 2, '4']]);
    returnWrite(returnBody($this->supplier, [[$this->a, 3]], ['goods_receipt_id' => $id]))->assertCreated();

    $over = returnWrite(returnBody($this->supplier, [[$this->b, 1], [$this->a, 3]], ['goods_receipt_id' => $id]));
    expectCode($over, 'lines.1.quantity', 'return_exceeds_receipt');
    expect($over->json('errors')['lines.1.quantity'][0]['params'])->toBe(['available' => 2]);

    $absent = returnWrite(returnBody($this->supplier, [[$this->c, 1]], ['goods_receipt_id' => $id]));
    expectCode($absent, 'lines.0.quantity', 'return_exceeds_receipt');
    expect($absent->json('errors')['lines.0.quantity'][0]['params'])->toBe(['available' => 0])
        ->and(DB::table('supplier_returns')->count())->toBe(1);
});

it('counts a variant received on two lines as one, line after line', function () {
    $id = postedReceipt($this->supplier, [[$this->a, 2, '10'], [$this->a, 3, '20']]);

    returnWrite(returnBody($this->supplier, [[$this->a, 4]], ['goods_receipt_id' => $id]))->assertCreated()
        ->assertJsonPath('data.total', '60.00');
    expectCode(returnWrite(returnBody($this->supplier, [[$this->a, 2]], ['goods_receipt_id' => $id])), 'lines.0.quantity',
        'return_exceeds_receipt');
    returnWrite(returnBody($this->supplier, [[$this->a, 1]], ['goods_receipt_id' => $id]))->assertCreated()
        ->assertJsonPath('data.total', '20.00');
    expect($this->supplier->fresh()->balance)->toBe('0.00');
});

it('returns unlinked goods at the branch average, or at a cost entered, with tax as entered', function () {
    stockUp($this->branch, $this->a, 10, '12');

    returnWrite(returnBody($this->supplier, [[$this->a, 4]], ['tax' => '2.00']))->assertCreated()
        ->assertJsonPath('data.value', '48.0000')
        ->assertJsonPath('data.tax', '2.00')
        ->assertJsonPath('data.total', '50.00')
        ->assertJsonPath('data.goods_receipt', null);
    expect($this->supplier->fresh()->balance)->toBe('-50.00')->and(levelAt($this->branch, $this->a)->avg_cost)->toBe('12.0000');

    returnWrite(returnBody($this->supplier, [[$this->a, 2, '15']]))->assertCreated()->assertJsonPath('data.total', '30.00');
    // Taken out at its own cost: (6 × 12 − 2 × 15) / 4.
    expect(levelAt($this->branch, $this->a)->avg_cost)->toBe('10.5000')->and($this->supplier->fresh()->balance)->toBe('-80.00');
});

it('refuses an unlinked return at a cost that takes out more than the level is worth', function () {
    stockUp($this->branch, $this->a, 5, '10');

    $over = returnWrite(returnBody($this->supplier, [[$this->a, 1, '1000']]));
    expectCode($over, 'lines.0.unit_cost', 'cost_exceeds_stock_value');
    expect($over->json('errors')['lines.0.unit_cost'][0]['params']['max'])->toBe('50.0000');
    // Every unit out at more than the average: refused too, though nothing is left to average.
    $all = returnWrite(returnBody($this->supplier, [[$this->a, 5, '10.0001']]));
    expectCode($all, 'lines.0.unit_cost', 'cost_exceeds_stock_value');
    expect($all->json('errors')['lines.0.unit_cost'][0]['params']['max'])->toBe('10.0000')
        ->and(DB::table('supplier_returns')->count())->toBe(0);

    returnWrite(returnBody($this->supplier, [[$this->a, 1, '10']]))->assertCreated()->assertJsonPath('data.total', '10.00');
    expect(levelAt($this->branch, $this->a))->quantity->toBe(4)->avg_cost->toBe('10.0000');
});

it('takes an unlinked return at the cap as the screen shows it, rounded down to the piaster', function () {
    stockUp($this->branch, $this->a, 5, '10');

    $over = returnWrite(returnBody($this->supplier, [[$this->a, 3, '16.67']]));
    expect($over->json('errors')['lines.0.unit_cost'][0]['params']['max'])->toBe('16.6666');

    returnWrite(returnBody($this->supplier, [[$this->a, 3, '16.66']]))->assertCreated()->assertJsonPath('data.total', '49.98');
    expect(levelAt($this->branch, $this->a))->quantity->toBe(2)->avg_cost->toBe('0.0100');
});

it('lets a linked return go at its receipt cost even above what the level is now worth', function () {
    $dear = postedReceipt($this->supplier, [[$this->b, 1, '100']]);
    postedReceipt($this->supplier, [[$this->b, 1, '0.01']]);
    app(CurrentBranch::class)->set($this->branch);
    DB::transaction(fn () => app(MoveStock::class)->handle($this->branch->id, [
        new Move($this->b->id, MovementType::AdjustmentOut, 1, null, 'stock_adjustment', str_repeat('1', 26)),
    ]));
    app(CurrentBranch::class)->clear();

    returnWrite(returnBody($this->supplier, [[$this->b, 1]], ['goods_receipt_id' => $dear]))->assertCreated()
        ->assertJsonPath('data.total', '100.00');
    expect(levelAt($this->branch, $this->b)->quantity)->toBe(0);
});

it('refuses to take stock below zero, linked or not', function () {
    stockUp($this->branch, $this->a, 3, '12');
    $over = returnWrite(returnBody($this->supplier, [[$this->a, 4]]));
    expectCode($over, 'lines.0.quantity', 'stock_insufficient');
    expect($over->json('errors')['lines.0.quantity'][0]['params']['available'])->toBe(3);

    $id = postedReceipt($this->supplier, [[$this->b, 5, '10']]);
    app(CurrentBranch::class)->set($this->branch);
    DB::transaction(fn () => app(MoveStock::class)->handle($this->branch->id, [
        new Move($this->b->id, MovementType::AdjustmentOut, 4, null, 'stock_adjustment', str_repeat('1', 26)),
    ]));
    app(CurrentBranch::class)->clear();

    $linked = returnWrite(returnBody($this->supplier, [[$this->b, 3]], ['goods_receipt_id' => $id]));
    expectCode($linked, 'lines.0.quantity', 'stock_insufficient');
    expect($linked->json('errors')['lines.0.quantity'][0]['params']['available'])->toBe(1)
        ->and(DB::table('supplier_returns')->count())->toBe(0)
        ->and($this->supplier->fresh()->balance)->toBe('50.00');
});

it('refuses to void a receipt once a return is linked to it', function () {
    $id = postedReceipt($this->supplier, [[$this->a, 5, '10']]);
    returnWrite(returnBody($this->supplier, [[$this->a, 1]], ['goods_receipt_id' => $id]))->assertCreated();

    expectCode(receiptWrite('POST', "/{$id}/void", ['reason' => 'خطأ']), 'receipt', 'receipt_has_returns');
    expect(DB::table('goods_receipts')->where('id', $id)->value('status'))->toBe('posted');
});

it('links only to a posted receipt of this supplier and branch; a linked line takes no cost and the return no tax', function () {
    $id = postedReceipt($this->supplier, [[$this->a, 5, '10']]);
    $other = Supplier::factory()->create();
    $draft = draftReceipt($this->supplier, [[$this->a, 1, '10']]);
    $void = postedReceipt($this->supplier, [[$this->b, 1, '10']]);
    receiptWrite('POST', "/{$void}/void", ['reason' => 'x'])->assertOk();

    expectCode(returnWrite(returnBody($other, [[$this->a, 1]], ['goods_receipt_id' => $id])), 'goods_receipt_id', 'exists');
    expectCode(returnWrite(returnBody($this->supplier, [[$this->a, 1]], ['goods_receipt_id' => $draft])), 'goods_receipt_id', 'exists');
    $toVoid = returnBody($this->supplier, [[$this->b, 1]], ['goods_receipt_id' => $void]);
    expectCode(returnWrite($toVoid), 'goods_receipt_id', 'already_void');
    $costed = returnBody($this->supplier, [[$this->a, 1, '9']], ['goods_receipt_id' => $id]);
    expectCode(returnWrite($costed), 'lines.0.unit_cost', 'prohibited');
    expectCode(returnWrite(returnBody($this->supplier, [[$this->a, 1]], ['goods_receipt_id' => $id, 'tax' => '1'])), 'tax', 'prohibited');
    expectCode(returnWrite(returnBody($this->supplier, [[$this->a, 1], [$this->a, 1]])), 'lines.1.variant_id', 'distinct');
    expectCode(returnWrite(returnBody($this->supplier, [[$this->a, 1]], ['returned_on' => '2027-03-11'])), 'returned_on', 'date_in_future');
    expectCode(returnWrite(returnBody($this->supplier, [], [])), 'lines', 'required');

    // Another branch's receipt cannot be returned from here.
    $elsewhere = Branch::factory()->create(['code' => 'ZAMALEK']);
    auth()->user()->branches()->attach($elsewhere->id);
    $mine = $this->branch;
    $this->branch = $elsewhere;
    expectCode(returnWrite(returnBody($this->supplier, [[$this->a, 1]], ['goods_receipt_id' => $id])), 'goods_receipt_id', 'exists');
    $this->branch = $mine;
    expect(DB::table('supplier_returns')->count())->toBe(0);
});

it('lowers what is left on a paid receipt and frees the payment for the next receipt', function () {
    $first = postedReceipt($this->supplier, [[$this->a, 10, '10']], ['tax' => '14.00']);
    paymentWrite('POST', '', paymentBody($this->supplier, '114.00'))->assertCreated();
    $second = postedReceipt($this->supplier, [[$this->b, 10, '10']]);

    returnWrite(returnBody($this->supplier, [[$this->a, 3]], ['goods_receipt_id' => $first]))->assertCreated();

    receiptGet("/{$first}")->assertJsonPath('data.paid', '79.80')->assertJsonPath('data.returned', '34.20')
        ->assertJsonPath('data.left', '0.00')->assertJsonPath('data.payment_status', 'paid');
    receiptGet("/{$second}")->assertJsonPath('data.paid', '34.20')->assertJsonPath('data.payment_status', 'partial');
    expect($this->supplier->fresh()->balance)->toBe('65.80');
});

it('needs purchases.manage and a branch', function () {
    $this->actingAs(receiptClerk(['suppliers.view', 'supplier_payments.create']), 'sanctum');
    returnWrite(returnBody($this->supplier, [[$this->a, 1]]))->assertForbidden();
});

it('shows a return with its lines; costs only to whoever may see them', function () {
    $id = postedReceipt($this->supplier, [[$this->a, 5, '10']]);
    $returnId = returnWrite(returnBody($this->supplier, [[$this->a, 2]], ['goods_receipt_id' => $id]))->json('data.id');

    $show = fn () => test()->withHeader('X-Branch-Id', test()->branch->id)->getJson(test()->tenantUrl("/api/supplier-returns/{$returnId}"));
    $show()->assertOk()->assertJsonPath('data.lines.0.unit_cost', '10.0000')->assertJsonPath('data.lines.0.variant.id', $this->a->id)
        ->assertJsonPath('data.supplier.id', $this->supplier->id)->assertJsonPath('data.total', '20.00');

    $this->actingAs(receiptClerk(['suppliers.view']), 'sanctum');
    $line = $show()->assertOk()->assertJsonPath('data.total', '20.00')->json('data.lines.0');
    expect($line)->not->toHaveKey('unit_cost')->and($line)->not->toHaveKey('value')->and($line)->not->toHaveKey('odd_unit_cost');

    $list = test()->withHeader('X-Branch-Id', test()->branch->id)
        ->getJson(test()->tenantUrl("/api/supplier-returns?supplier_id={$this->supplier->id}"))->assertOk();
    expect($list->json('meta.total'))->toBe(1)->and($list->json('data.0.number'))->toBe('SR-MAADI-2027-000001');
    // Ids are found whatever their case.
    [$supplier, $receipt] = [strtoupper($this->supplier->id), strtoupper($id)];
    expect(test()->getJson(test()->tenantUrl("/api/supplier-returns?supplier_id={$supplier}&goods_receipt_id={$receipt}"))
        ->json('meta.total'))->toBe(1);
});

it('reads the returns list in a fixed number of queries, and names a return as a movement\'s source', function () {
    $id = postedReceipt($this->supplier, [[$this->a, 9, '10'], [$this->b, 9, '10']]);
    $count = function (): int {
        DB::flushQueryLog();
        DB::enableQueryLog();
        test()->getJson(test()->tenantUrl('/api/supplier-returns'))->assertOk();
        DB::disableQueryLog();

        return count(DB::getQueryLog());
    };

    $first = returnWrite(returnBody($this->supplier, [[$this->a, 1]], ['goods_receipt_id' => $id]))->json('data.id');
    $one = $count();
    returnWrite(returnBody($this->supplier, [[$this->b, 1]], ['goods_receipt_id' => $id]))->assertCreated();
    stockUp($this->branch, $this->c, 2, '5');
    returnWrite(returnBody($this->supplier, [[$this->c, 1]]))->assertCreated();

    expect($count())->toBe($one)->and($one)->toBeLessThanOrEqual(10);

    $this->actingAs(receiptClerk(['products.view']), 'sanctum');
    test()->withHeader('X-Branch-Id', test()->branch->id)
        ->getJson(test()->tenantUrl("/api/variants/{$this->a->id}/movements"))->assertOk()
        ->assertJsonPath('data.0.type', 'supplier_return')
        ->assertJsonPath('data.0.source.id', $first)
        ->assertJsonPath('data.0.source.number', 'SR-MAADI-2027-000001');
});

it('refuses a linked return dated before the receipt', function () {
    $id = postedReceipt($this->supplier, [[$this->a, 2, '10']], ['received_on' => '2027-03-05']);

    $early = returnWrite(returnBody($this->supplier, [[$this->a, 1]], ['goods_receipt_id' => $id, 'returned_on' => '2027-03-04']));
    expectCode($early, 'returned_on', 'return_before_receipt');
    expect($early->json('errors')['returned_on'][0]['params'])->toBe(['date' => '2027-03-05']);

    returnWrite(returnBody($this->supplier, [[$this->a, 1]], ['goods_receipt_id' => $id, 'returned_on' => '2027-03-05']))->assertCreated();
});
