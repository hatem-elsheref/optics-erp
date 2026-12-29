<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Suppliers\Actions\PostReceipt;
use App\Modules\Suppliers\Actions\RecordPayment;
use App\Modules\Suppliers\Actions\RecordSupplierReturn;
use App\Modules\Suppliers\Actions\SaveReceiptDraft;
use App\Modules\Suppliers\Data\PaymentData;
use App\Modules\Suppliers\Data\ReceiptData;
use App\Modules\Suppliers\Data\ReceiptLineData;
use App\Modules\Suppliers\Data\ReturnData;
use App\Modules\Suppliers\Data\ReturnLineData;
use App\Modules\Suppliers\Enums\PaymentMethod;
use App\Modules\Suppliers\Models\Supplier;
use App\Shared\Branching\CurrentBranch;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Tests\Support\WithoutTenantTransaction;

// Real transactions on two connections (Review Focus 1): no wrapping transaction, so rows are deleted by hand.
uses(WithoutTenantTransaction::class);

beforeEach(function () {
    $this->branch = Branch::factory()->create(['code' => 'PCONC']);
    $this->user = receiptClerkIn($this->branch);
    $this->supplier = Supplier::factory()->create(['code' => 'S-PCONC']);
    $this->variant = shelfVariant('V-PCONC');
    $this->actingAs($this->user);
    app(CurrentBranch::class)->set($this->branch);
    $this->draft = fn (string $cost): string => app(SaveReceiptDraft::class)->handle(new ReceiptData(
        $this->supplier->id, null, null, CarbonImmutable::parse('2027-03-01', 'Africa/Cairo'), '0', '0', null,
        [new ReceiptLineData($this->variant->id, 10, $cost)],
    ), $this->user)->id;
    $this->pay = fn (string $amount) => app(RecordPayment::class)->handle(new PaymentData(
        $this->supplier->id, $amount, PaymentMethod::Cash, null, null, null,
        CarbonImmutable::parse('2027-03-02', 'Africa/Cairo'), null, null,
    ), $this->user);
});

afterEach(function () {
    DB::setDefaultConnection('tenant');
    $receipts = DB::table('goods_receipts')->where('supplier_id', $this->supplier->id)->pluck('id');
    $payments = DB::table('supplier_payments')->where('supplier_id', $this->supplier->id)->pluck('id');
    DB::table('audit_events')->whereIn('subject_id', [...$receipts, ...$payments])->delete();
    $returns = DB::table('supplier_returns')->where('supplier_id', $this->supplier->id)->pluck('id');
    DB::table('audit_events')->whereIn('subject_id', $returns)->delete();
    DB::table('supplier_return_lines')->whereIn('supplier_return_id', $returns)->delete();
    DB::table('supplier_returns')->whereIn('id', $returns)->delete();
    DB::table('supplier_payment_allocations')->whereIn('payment_id', $payments)->delete();
    DB::table('supplier_payments')->whereIn('id', $payments)->delete();
    DB::table('supplier_variant_prices')->where('supplier_id', $this->supplier->id)->delete();
    DB::table('supplier_ledger')->where('supplier_id', $this->supplier->id)->delete();
    DB::table('stock_movements')->where('branch_id', $this->branch->id)->delete();
    DB::table('stock_levels')->where('branch_id', $this->branch->id)->delete();
    DB::table('goods_receipt_lines')->whereIn('goods_receipt_id', $receipts)->delete();
    DB::table('goods_receipts')->whereIn('id', $receipts)->delete();
    DB::table('document_sequences')->where('branch_id', $this->branch->id)->delete();
    DB::table('suppliers')->where('id', $this->supplier->id)->delete();
    DB::table('product_variants')->where('id', $this->variant->id)->delete();
    DB::table('products')->where('id', $this->variant->product_id)->delete();
    DB::table('branch_user')->where('user_id', $this->user->id)->delete();
    DB::table('users')->where('id', $this->user->id)->delete();
    DB::table('roles')->where('id', $this->user->role_id)->delete();
    DB::table('branches')->where('id', $this->branch->id)->delete();
    app(CurrentBranch::class)->clear();
});

/** The supplier's balance is its ledger's sum, and no receipt is paid past its total nor past its allocations. */
function expectPaymentsAddUp(Supplier $supplier): void
{
    $sum = DB::table('supplier_ledger')->where('supplier_id', $supplier->id)
        ->selectRaw('cast(sum(amount) as decimal(14,2)) as s')->value('s');
    expect(DB::table('suppliers')->where('id', $supplier->id)->value('balance'))->toBe((string) $sum);

    foreach (DB::table('goods_receipts')->where('supplier_id', $supplier->id)->get(['id', 'paid', 'total']) as $receipt) {
        $allocated = (string) DB::table('supplier_payment_allocations')->where('goods_receipt_id', $receipt->id)
            ->selectRaw('cast(coalesce(sum(amount), 0) as decimal(14,2)) as s')->value('s');
        expect($receipt->paid)->toBe($allocated)->and(bccomp($receipt->paid, $receipt->total, 2))->toBeLessThanOrEqual(0);
    }
}

it('records two payments at once one after the other, never paying a receipt twice', function () {
    $receipt = ($this->draft)('10');
    app(PostReceipt::class)->handle($receipt, $this->user);

    twoLedgerConnections(function (): void {
        DB::connection('first')->beginTransaction();
        onLedger('first', fn () => ($this->pay)('70.00'));

        // The second waits on the first's locks (sequence, then the supplier) and gives up.
        expect(fn () => onLedger('second', fn () => ($this->pay)('70.00')))->toThrow(QueryException::class, 'Lock wait timeout');

        DB::connection('first')->commit();
        onLedger('second', fn () => ($this->pay)('70.00'));
    });

    expect(DB::table('goods_receipts')->where('id', $receipt)->value('paid'))->toBe('100.00')
        ->and(DB::table('suppliers')->where('id', $this->supplier->id)->value('balance'))->toBe('-40.00')
        ->and(DB::table('supplier_payments')->where('supplier_id', $this->supplier->id)->pluck('number')->sort()->values()->all())
        ->toBe(['SP-PCONC-2027-000001', 'SP-PCONC-2027-000002']);
    expectPaymentsAddUp($this->supplier);
})->group('mysql');

it('lets a payment racing a posting wait, then pay the receipt just posted', function () {
    $receipt = ($this->draft)('10');

    twoLedgerConnections(function () use ($receipt): void {
        DB::connection('first')->beginTransaction();
        onLedger('first', fn () => app(PostReceipt::class)->handle($receipt, $this->user));

        // The payment needs the supplier the posting holds.
        expect(fn () => onLedger('second', fn () => ($this->pay)('30.00')))->toThrow(QueryException::class, 'Lock wait timeout');

        DB::connection('first')->commit();
        onLedger('second', fn () => ($this->pay)('30.00'));
    });

    expect(DB::table('goods_receipts')->where('id', $receipt)->value('paid'))->toBe('30.00')
        ->and(DB::table('suppliers')->where('id', $this->supplier->id)->value('balance'))->toBe('70.00');
    expectPaymentsAddUp($this->supplier);
})->group('mysql');

it('lets a posting racing a payment wait, then take the advance', function () {
    $receipt = ($this->draft)('10');

    twoLedgerConnections(function () use ($receipt): void {
        DB::connection('first')->beginTransaction();
        onLedger('first', fn () => ($this->pay)('30.00'));

        expect(fn () => onLedger('second', fn () => app(PostReceipt::class)->handle($receipt, $this->user)))
            ->toThrow(QueryException::class, 'Lock wait timeout');

        DB::connection('first')->commit();
        onLedger('second', fn () => app(PostReceipt::class)->handle($receipt, $this->user));
    });

    expect(DB::table('goods_receipts')->where('id', $receipt)->value('paid'))->toBe('30.00')
        ->and(DB::table('suppliers')->where('id', $this->supplier->id)->value('balance'))->toBe('70.00');
    expectPaymentsAddUp($this->supplier);
})->group('mysql');

it('lets a return and a payment on the same supplier take turns, the receipt never paid past what it owes', function () {
    $receipt = ($this->draft)('10');
    app(PostReceipt::class)->handle($receipt, $this->user);
    $return = fn () => app(RecordSupplierReturn::class)->handle(new ReturnData(
        $this->supplier->id, $receipt, CarbonImmutable::parse('2027-03-02', 'Africa/Cairo'), 'تالف', null,
        [new ReturnLineData($this->variant->id, 4)],
    ), $this->user);

    twoLedgerConnections(function () use ($return): void {
        DB::connection('first')->beginTransaction();
        onLedger('first', fn () => ($this->pay)('100.00'));

        // The return needs the supplier the payment holds.
        expect(fn () => onLedger('second', $return))->toThrow(QueryException::class, 'Lock wait timeout');

        DB::connection('first')->commit();
        onLedger('second', $return);
    });

    // Paid in full, then 40 came back: the receipt keeps 60 paid and the 40 is an advance again.
    expect(DB::table('goods_receipts')->where('id', $receipt)->first(['paid', 'returned']))
        ->toEqual((object) ['paid' => '60.00', 'returned' => '40.00'])
        ->and(DB::table('suppliers')->where('id', $this->supplier->id)->value('balance'))->toBe('-40.00');
    expectPaymentsAddUp($this->supplier);
    expectAllocationsConsistent();
})->group('mysql');
