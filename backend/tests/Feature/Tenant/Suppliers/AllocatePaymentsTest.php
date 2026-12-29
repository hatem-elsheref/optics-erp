<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Suppliers\Actions\AllocatePayments;
use App\Modules\Suppliers\Data\Allocation;
use App\Modules\Suppliers\Models\Supplier;
use App\Shared\Http\ApiError;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

// The picked mode is what supplier payments (Task 5) call; the automatic mode is covered by posting and voiding.

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI']);
    $this->actingAs(receiptClerk(), 'sanctum');
    $this->supplier = Supplier::factory()->create();
    $this->receipt = draftReceipt($this->supplier, [[shelfVariant('V-1'), 10, '10']]);
    receiptWrite('POST', "/{$this->receipt}/post")->assertOk();
});

afterEach(function () {
    expectLedgerConsistent();
    expectAllocationsConsistent();
});

/** @param  list<Allocation>  $picked */
function allocatePicked(array $picked, string $payment): void
{
    DB::transaction(fn () => app(AllocatePayments::class)->toReceipts(Supplier::lockForPosting(test()->supplier->id), $picked, $payment));
}

function refusalOf(Closure $work): ApiError
{
    try {
        $work();
    } catch (ApiError $error) {
        return $error;
    }

    throw new LogicException('Expected a refusal.');
}

it('adds a second allocation of the same payment to the same receipt to its row', function () {
    $payment = unallocatedPayment($this->supplier, '50.00');

    allocatePicked([new Allocation($this->receipt, '20.00')], $payment);
    allocatePicked([new Allocation($this->receipt, '10.00')], $payment);

    expect(DB::table('supplier_payment_allocations')->get(['payment_id', 'goods_receipt_id', 'amount'])->map(fn ($r) => (array) $r)->all())
        ->toBe([['payment_id' => $payment, 'goods_receipt_id' => $this->receipt, 'amount' => '30.00']])
        ->and(DB::table('goods_receipts')->where('id', $this->receipt)->value('paid'))->toBe('30.00');
});

it('refuses more than a receipt has left, and a receipt that is not posted', function () {
    $payment = unallocatedPayment($this->supplier, '500.00');
    allocatePicked([new Allocation($this->receipt, '30.00')], $payment);

    $twice = [new Allocation($this->receipt, '50.00'), new Allocation($this->receipt, '20.01')];
    $over = refusalOf(fn () => allocatePicked($twice, $payment));
    expect([$over->field, $over->errorCode, $over->params])->toBe(['allocations.1.amount', 'allocation_exceeds', ['left' => '20.00']]);

    $draft = draftReceipt($this->supplier, [[shelfVariant('V-2'), 1, '5']]);
    $missing = refusalOf(fn () => allocatePicked([new Allocation($draft, '1.00')], $payment));
    expect([$missing->field, $missing->errorCode])->toBe(['allocations.0.receipt_id', 'exists'])
        ->and(DB::table('goods_receipts')->where('id', $this->receipt)->value('paid'))->toBe('30.00');
});
