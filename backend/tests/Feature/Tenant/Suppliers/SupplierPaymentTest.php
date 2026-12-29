<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Branches\Models\Branch;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Models\SupplierPayment;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI']);
    $this->actingAs(receiptClerk(['suppliers.view', 'purchases.manage', 'products.view', 'supplier_payments.create']), 'sanctum');
    $this->supplier = Supplier::factory()->create();
    $this->a = shelfVariant('V-1');
});

afterEach(function () {
    expectStockConsistent();
    expectLedgerConsistent();
    expectAllocationsConsistent();
});

/** @return array{0: string, 1: string, 2: string} three receipts: 100 on 1 March, 50 on 5 March, 80 on 2 March */
function threeReceipts(): array
{
    $supplier = test()->supplier;
    $a = test()->a;

    return [
        postedReceipt($supplier, [[$a, 10, '10']], ['received_on' => '2027-03-01']),
        postedReceipt($supplier, [[$a, 5, '10']], ['received_on' => '2027-03-05']),
        postedReceipt($supplier, [[$a, 8, '10']], ['received_on' => '2027-03-02']),
    ];
}

function paidOf(string $receipt): string
{
    return DB::table('goods_receipts')->where('id', $receipt)->value('paid');
}

it('records a payment: number, ledger, oldest receipts paid first, audited', function () {
    [$first, $last, $middle] = threeReceipts();

    $response = paymentWrite('POST', '', paymentBody($this->supplier, '150.00', ['reference' => 'TRX-77', 'method' => 'instapay']))
        ->assertCreated()
        ->assertJsonPath('data.number', 'SP-MAADI-2027-000001')
        ->assertJsonPath('data.amount', '150.00')
        ->assertJsonPath('data.method', 'instapay')
        ->assertJsonPath('data.status', 'posted')
        ->assertJsonPath('data.allocated', '150.00')
        ->assertJsonCount(2, 'data.allocations');

    expect([paidOf($first), paidOf($middle), paidOf($last)])->toBe(['100.00', '50.00', '0.00'])
        ->and($this->supplier->fresh()->balance)->toBe('80.00')
        ->and(DB::table('supplier_ledger')->where(['source_id' => $response->json('data.id'), 'type' => 'payment'])->value('amount'))
        ->toBe('-150.00');

    receiptGet("/{$first}")->assertJsonPath('data.payment_status', 'paid');
    receiptGet("/{$middle}")->assertJsonPath('data.payment_status', 'partial')->assertJsonPath('data.left', '30.00');
    receiptGet("/{$last}")->assertJsonPath('data.payment_status', 'unpaid');

    $audit = AuditEvent::query()->where('event', 'supplier_payment.created')->sole();
    expect($audit->data)->toMatchArray(['number' => 'SP-MAADI-2027-000001', 'supplier_id' => $this->supplier->id, 'amount' => '150.00'])
        ->and($audit->amount_minor)->toBe(15000);
});

it('pays exactly the receipts picked, and leaves the rest unallocated', function () {
    [$first, $last] = threeReceipts();

    paymentWrite('POST', '', paymentBody($this->supplier, '60.00', ['allocations' => [['receipt_id' => $last, 'amount' => '50.00']]]))
        ->assertCreated()->assertJsonPath('data.allocated', '50.00');

    expect([paidOf($first), paidOf($last)])->toBe(['0.00', '50.00'])->and($this->supplier->fresh()->balance)->toBe('170.00');
});

it('refuses picked amounts over a receipt\'s left or over the payment', function () {
    [$first, $last] = threeReceipts();

    $over = paymentWrite('POST', '', paymentBody($this->supplier, '200.00', [
        'allocations' => [['receipt_id' => $last, 'amount' => '50.01']],
    ]));
    expectCode($over, 'allocations.0.amount', 'allocation_exceeds');
    expect($over->json('errors')['allocations.0.amount'][0]['params'])->toBe(['left' => '50.00']);

    $sum = paymentWrite('POST', '', paymentBody($this->supplier, '60.00', ['allocations' => [
        ['receipt_id' => $last, 'amount' => '30.00'], ['receipt_id' => $first, 'amount' => '30.01'],
    ]]));
    expectCode($sum, 'allocations', 'allocation_exceeds');
    expect($sum->json('errors')['allocations'][0]['params'])->toBe(['left' => '60.00'])
        ->and(DB::table('supplier_payments')->count())->toBe(0)
        ->and($this->supplier->fresh()->balance)->toBe('230.00');
});

it('keeps an advance and puts it against the next receipt posted', function () {
    $first = postedReceipt($this->supplier, [[$this->a, 10, '10']]);
    paymentWrite('POST', '', paymentBody($this->supplier, '150.00'))->assertCreated()->assertJsonPath('data.allocated', '100.00');
    expect($this->supplier->fresh()->balance)->toBe('-50.00')->and(paidOf($first))->toBe('100.00');

    $next = postedReceipt($this->supplier, [[$this->a, 8, '10']]);
    expect(paidOf($next))->toBe('50.00')->and($this->supplier->fresh()->balance)->toBe('30.00');
    receiptGet("/{$next}")->assertJsonPath('data.payment_status', 'partial');
});

it('needs both cheque fields for a cheque, and none for other methods', function () {
    expectCode(paymentWrite('POST', '', paymentBody($this->supplier, '10', ['method' => 'cheque', 'cheque_due_on' => '2027-04-01'])),
        'cheque_no', 'cheque_fields_required');
    expectCode(paymentWrite('POST', '', paymentBody($this->supplier, '10', ['method' => 'cheque', 'cheque_no' => '12345'])),
        'cheque_due_on', 'cheque_fields_required');
    expectCode(paymentWrite('POST', '', paymentBody($this->supplier, '10', ['cheque_no' => '12345'])), 'cheque_no', 'prohibited');

    // A cheque may fall due later than today.
    $cheque = ['method' => 'cheque', 'cheque_no' => '12345', 'cheque_due_on' => '2027-06-01'];
    paymentWrite('POST', '', paymentBody($this->supplier, '10', $cheque))
        ->assertCreated()->assertJsonPath('data.cheque_no', '12345')->assertJsonPath('data.cheque_due_on', '2027-06-01');
});

it('validates the amount, method and dates', function () {
    expectCode(paymentWrite('POST', '', paymentBody($this->supplier, '0')), 'amount', 'min');
    expectCode(paymentWrite('POST', '', paymentBody($this->supplier, '1.001')), 'amount', 'decimal');
    expectCode(paymentWrite('POST', '', paymentBody($this->supplier, '1', ['method' => 'gold'])), 'method', 'in');
    expectCode(paymentWrite('POST', '', paymentBody($this->supplier, '1', ['paid_on' => '2027-03-11'])), 'paid_on', 'date_in_future');
    $unknown = ['supplier_id' => str_repeat('0', 26)];
    expectCode(paymentWrite('POST', '', paymentBody($this->supplier, '1', $unknown)), 'supplier_id', 'exists');
});

it('voids a payment: allocations removed, balance back, other money re-allocated, audited once', function () {
    [$first, $last, $middle] = threeReceipts();
    $advance = unallocatedPayment($this->supplier, '20.00', '2027-03-01');
    $id = paymentWrite('POST', '', paymentBody($this->supplier, '150.00'))->assertCreated()->json('data.id');
    // The advance went first (older), then 150 of this one: 80 to the first receipt, 70 to the middle one.
    expect([paidOf($first), paidOf($middle), paidOf($last)])->toBe(['100.00', '70.00', '0.00']);

    paymentWrite('POST', "/{$id}/void", ['reason' => 'شيك مرتد'])->assertOk()
        ->assertJsonPath('data.status', 'void')
        ->assertJsonPath('data.void_reason', 'شيك مرتد')
        ->assertJsonPath('data.allocated', '0.00');

    expect(DB::table('supplier_payment_allocations')->where('payment_id', $id)->count())->toBe(0)
        ->and(DB::table('supplier_payment_allocations')->where('payment_id', $advance)->sum('amount'))->toEqual('20.00')
        ->and([paidOf($first), paidOf($middle), paidOf($last)])->toBe(['20.00', '0.00', '0.00'])
        ->and($this->supplier->fresh()->balance)->toBe('210.00')
        ->and(DB::table('supplier_ledger')->where(['source_id' => $id, 'type' => 'payment_void'])->value('amount'))->toBe('150.00');

    expectCode(paymentWrite('POST', "/{$id}/void", ['reason' => 'x']), 'payment', 'already_void');
    expectCode(paymentWrite('POST', "/{$id}/void", []), 'reason', 'required');
    expect(AuditEvent::query()->where('event', 'supplier_payment.voided')->sole()->reason)->toBe('شيك مرتد');
});

it('voids only a payment of the current branch, with the permission', function () {
    $id = paymentWrite('POST', '', paymentBody($this->supplier, '10'))->assertCreated()->json('data.id');
    $elsewhere = Branch::factory()->create(['code' => 'ZAMALEK']);
    auth()->user()->branches()->attach($elsewhere->id);
    $home = $this->branch;
    $this->branch = $elsewhere;
    paymentWrite('POST', "/{$id}/void", ['reason' => 'x'])->assertNotFound();
    $this->branch = $home;

    $this->actingAs(receiptClerk(['suppliers.view', 'purchases.manage']), 'sanctum');
    paymentWrite('POST', "/{$id}/void", ['reason' => 'x'])->assertForbidden();
    paymentWrite('POST', '', paymentBody($this->supplier, '10'))->assertForbidden();
});

it('lists outstanding receipts of a supplier across branches, oldest first', function () {
    [$first, $last, $middle] = threeReceipts();
    paymentWrite('POST', '', paymentBody($this->supplier, '100.00'))->assertCreated();
    $elsewhere = Branch::factory()->create(['code' => 'ZAMALEK']);
    auth()->user()->branches()->attach($elsewhere->id);
    $home = $this->branch;
    $this->branch = $elsewhere;
    $there = postedReceipt($this->supplier, [[$this->a, 1, '7']], ['received_on' => '2027-02-01']);
    $this->branch = $home;

    $this->actingAs(receiptClerk(['suppliers.view']), 'sanctum');
    $response = test()->getJson(test()->tenantUrl("/api/suppliers/{$this->supplier->id}/outstanding"))->assertOk();

    expect(array_column($response->json('data'), 'id'))->toBe([$there, $middle, $last])
        ->and($response->json('data.0.branch.code'))->toBe('ZAMALEK')
        ->and($response->json('data.1.left'))->toBe('80.00')
        ->and($response->json('meta.total'))->toBe(3)
        ->and($response->json('meta.left'))->toBe('137.00');
});

it('lists payments shop-wide and shows one with its allocations', function () {
    [$first] = threeReceipts();
    $id = paymentWrite('POST', '', paymentBody($this->supplier, '40.00', ['reference' => 'REF-9']))->json('data.id');
    paymentWrite('POST', '', paymentBody($this->supplier, '5.00', ['paid_on' => '2027-03-01']))->assertCreated();

    $this->actingAs(receiptClerk(['suppliers.view']), 'sanctum');
    $list = test()->getJson(test()->tenantUrl("/api/supplier-payments?supplier_id={$this->supplier->id}"))->assertOk();
    expect($list->json('meta.total'))->toBe(2)->and($list->json('data.0.id'))->toBe($id)
        ->and(test()->getJson(test()->tenantUrl('/api/supplier-payments?q=REF-9'))->json('meta.total'))->toBe(1);
    // An id is found whatever its case.
    $upper = strtoupper($this->supplier->id);
    expect(test()->getJson(test()->tenantUrl("/api/supplier-payments?supplier_id={$upper}"))->json('meta.total'))->toBe(2);

    test()->getJson(test()->tenantUrl("/api/supplier-payments/{$id}"))->assertOk()
        ->assertJsonPath('data.allocations.0.receipt.id', $first)
        ->assertJsonPath('data.allocations.0.amount', '40.00')
        ->assertJsonPath('data.branch.code', 'MAADI');
});

it('reads the payments list in a fixed number of queries', function () {
    threeReceipts();
    $count = function (): int {
        DB::flushQueryLog();
        DB::enableQueryLog();
        test()->getJson(test()->tenantUrl('/api/supplier-payments'))->assertOk();
        DB::disableQueryLog();

        return count(DB::getQueryLog());
    };

    paymentWrite('POST', '', paymentBody($this->supplier, '10'))->assertCreated();
    $one = $count();
    paymentWrite('POST', '', paymentBody($this->supplier, '20'))->assertCreated();
    paymentWrite('POST', '', paymentBody(Supplier::factory()->create(), '30'))->assertCreated();

    expect($count())->toBe($one)->and($one)->toBeLessThanOrEqual(10);
});

it('keeps a payment as written: only a void may change it, and only its void fields', function () {
    $id = paymentWrite('POST', '', paymentBody($this->supplier, '10'))->assertCreated()->json('data.id');
    $payment = SupplierPayment::query()->acrossBranches()->findOrFail($id);
    $voidAndNote = fn () => $payment->refresh()->forceFill(['status' => 'void', 'note' => 'x'])->save();

    expect(fn () => $payment->forceFill(['amount' => '11.00'])->save())->toThrow(LogicException::class, 'immutable')
        ->and($voidAndNote)->toThrow(LogicException::class, 'immutable')
        ->and(fn () => $payment->refresh()->delete())->toThrow(LogicException::class, 'immutable')
        ->and(DB::table('supplier_payments')->where('id', $id)->value('amount'))->toBe('10.00');
});

it('reads the outstanding receipts in a fixed number of queries', function () {
    $count = function (): int {
        DB::flushQueryLog();
        DB::enableQueryLog();
        test()->getJson(test()->tenantUrl("/api/suppliers/{$this->supplier->id}/outstanding"))->assertOk();
        DB::disableQueryLog();

        return count(DB::getQueryLog());
    };

    postedReceipt($this->supplier, [[$this->a, 1, '10']]);
    $one = $count();
    postedReceipt($this->supplier, [[$this->a, 2, '10']]);
    postedReceipt($this->supplier, [[shelfVariant('V-9'), 3, '10']]);

    expect($count())->toBe($one)->and($one)->toBeLessThanOrEqual(10);
});

it('funds picked allocations from the payment being recorded only, even back-dated behind an advance', function () {
    $receipt = postedReceipt($this->supplier, [[$this->a, 10, '10']], ['received_on' => '2027-03-01']);
    $advance = unallocatedPayment($this->supplier, '50.00', '2027-03-05');
    $picked = paymentWrite('POST', '', paymentBody($this->supplier, '60.00', [
        'paid_on' => '2027-03-01', 'allocations' => [['receipt_id' => $receipt, 'amount' => '40.00']],
    ]))->assertCreated()->assertJsonPath('data.allocated', '40.00')->json('data.id');

    expect(DB::table('supplier_payment_allocations')->get(['payment_id', 'amount'])->map(fn ($r) => (array) $r)->all())
        ->toBe([['payment_id' => $picked, 'amount' => '40.00']])
        ->and(test()->getJson(test()->tenantUrl("/api/supplier-payments/{$advance}"))->json('data.allocated'))->toBe('0.00');

    // Voiding the advance leaves the picked money where it is; the void then puts what is free (20 of the picked
    // payment) against the receipt.
    paymentWrite('POST', "/{$advance}/void", ['reason' => 'x'])->assertOk()->assertJsonPath('data.allocated', '0.00');
    expect(paidOf($receipt))->toBe('60.00');

    paymentWrite('POST', "/{$picked}/void", ['reason' => 'x'])->assertOk();
    expect(paidOf($receipt))->toBe('0.00')->and($this->supplier->fresh()->balance)->toBe('100.00');
});

it('records an advance with nothing allocated when allocations is an empty list', function () {
    $receipt = postedReceipt($this->supplier, [[$this->a, 10, '10']]);

    paymentWrite('POST', '', paymentBody($this->supplier, '30.00', ['allocations' => []]))->assertCreated()
        ->assertJsonPath('data.allocated', '0.00');
    expect(paidOf($receipt))->toBe('0.00')->and($this->supplier->fresh()->balance)->toBe('70.00');
});
