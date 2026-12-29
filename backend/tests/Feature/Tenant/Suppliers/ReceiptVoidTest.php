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
    $this->actingAs(receiptClerk(), 'sanctum');
    $this->supplier = Supplier::factory()->create();
    $this->a = shelfVariant('V-1');
    $this->b = shelfVariant('V-2');
});

afterEach(function () {
    expectStockConsistent();
    expectLedgerConsistent();
    expectAllocationsConsistent();
});

/** @param  list<array{0: mixed, 1: int, 2: string}>  $lines */
function postedReceipt(Supplier $supplier, array $lines, array $extra = []): string
{
    $id = draftReceipt($supplier, $lines, $extra);
    receiptWrite('POST', "/{$id}/post")->assertOk();

    return $id;
}

it('voids: stock and balance back, with the reason, audited', function () {
    stockUp($this->branch, $this->a, 2, '10');
    $id = postedReceipt($this->supplier, [[$this->a, 5, '20'], [$this->b, 3, '7']], ['discount' => '11.00', 'tax' => '5']);

    receiptWrite('POST', "/{$id}/void", ['reason' => 'فاتورة مكررة'])->assertOk()
        ->assertJsonPath('data.status', 'void')
        ->assertJsonPath('data.void_reason', 'فاتورة مكررة')
        ->assertJsonPath('data.payment_status', null)
        ->assertJsonPath('data.number', 'GRN-MAADI-2027-000001');

    // The value taken out is exactly what came in; the average itself rounds at each move (4 places, MoveStock).
    expect(levelAt($this->branch, $this->a)->quantity)->toBe(2)
        ->and(abs((float) bcsub(levelAt($this->branch, $this->a)->avg_cost, '10', 4)))->toBeLessThanOrEqual(0.0003)
        ->and(levelAt($this->branch, $this->b)->quantity)->toBe(0)
        ->and($this->supplier->fresh()->balance)->toBe('0.00');

    $voids = DB::table('stock_movements')->where(['source_id' => $id, 'type' => 'receipt_void'])->orderBy('id')->get();
    $ins = DB::table('stock_movements')->where(['source_id' => $id, 'type' => 'receipt'])->orderBy('id')->get();
    expect($voids->pluck('unit_cost')->all())->toBe($ins->pluck('unit_cost')->all())
        ->and($voids->pluck('quantity')->all())->toBe($ins->pluck('quantity')->map(fn (int $q): int => -$q)->all())
        ->and(movementsValue($ins))->toBe('110.0000')
        ->and(DB::table('supplier_ledger')->where(['source_id' => $id, 'type' => 'receipt_void'])->value('amount'))->toBe('-115.00');

    $audit = AuditEvent::query()->where('event', 'receipt.voided')->sole();
    expect($audit->reason)->toBe('فاتورة مكررة')->and($audit->data)->toMatchArray(['number' => 'GRN-MAADI-2027-000001']);
});

it('refuses a void once part of the goods left: stock_insufficient on the line, with what is left', function () {
    $id = postedReceipt($this->supplier, [[$this->b, 1, '3'], [$this->a, 5, '20']]);
    app(CurrentBranch::class)->set($this->branch);
    DB::transaction(fn () => app(MoveStock::class)->handle($this->branch->id, [
        new Move($this->a->id, MovementType::AdjustmentOut, 2, null, 'stock_adjustment', str_repeat('1', 26)),
    ]));
    app(CurrentBranch::class)->clear();

    $response = receiptWrite('POST', "/{$id}/void", ['reason' => 'خطأ']);
    expectCode($response, 'lines.1.quantity', 'stock_insufficient');
    expect($response->json('errors')['lines.1.quantity'][0]['params']['available'])->toBe(3)
        ->and(DB::table('goods_receipts')->value('status'))->toBe('posted')
        ->and($this->supplier->fresh()->balance)->toBe('103.00');
});

it('refuses twice: already_void; a draft: not_draft; without a reason: required', function () {
    $id = postedReceipt($this->supplier, [[$this->a, 1, '5']]);
    expectCode(receiptWrite('POST', "/{$id}/void", []), 'reason', 'required');
    receiptWrite('POST', "/{$id}/void", ['reason' => 'x'])->assertOk();
    expectCode(receiptWrite('POST', "/{$id}/void", ['reason' => 'x']), 'receipt', 'already_void');

    $draft = draftReceipt($this->supplier, [[$this->a, 1, '5']]);
    expectCode(receiptWrite('POST', "/{$draft}/void", ['reason' => 'x']), 'receipt', 'not_draft');
});

it('releases its allocations to the payments, which then pay other receipts', function () {
    $payment = unallocatedPayment($this->supplier, '100.00', '2027-01-05');
    $first = postedReceipt($this->supplier, [[$this->a, 6, '10']]);
    $second = postedReceipt($this->supplier, [[$this->b, 8, '10']]);

    expect(DB::table('goods_receipts')->where('id', $second)->value('paid'))->toBe('40.00');

    receiptWrite('POST', "/{$first}/void", ['reason' => 'مرتجع كامل'])->assertOk()->assertJsonPath('data.paid', '0.00');

    expect(DB::table('supplier_payment_allocations')->where('goods_receipt_id', $first)->count())->toBe(0)
        ->and(DB::table('goods_receipts')->where('id', $second)->value('paid'))->toBe('80.00')
        ->and(DB::table('supplier_payment_allocations')->where('payment_id', $payment)->sum('amount'))->toEqual('80.00')
        ->and($this->supplier->fresh()->balance)->toBe('-20.00');
});
