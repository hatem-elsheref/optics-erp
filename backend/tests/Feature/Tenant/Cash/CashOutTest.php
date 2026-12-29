<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Branches\Models\Branch;
use App\Modules\Cash\Actions\PostCashMovement;
use App\Modules\Cash\Enums\CashMovementType;
use App\Modules\Cash\Models\CashMovement;
use App\Modules\Cash\Models\CashShift;
use App\Modules\Cash\Support\OpenShiftLock;
use App\Shared\Branching\CurrentBranch;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'CCC']);
    $this->cashier = cashier();
});

afterEach(fn () => expectDrawerConsistent());

function expectedCash(string $shift): string
{
    return DB::table('cash_shifts')->where('id', $shift)->value('expected_cash');
}

it('cashes out an expense with a reason: expected cash falls by it, audited', function () {
    $shift = openShiftAs($this->cashier, '500.00');

    cashOut('expense', '120.00', ['reason' => 'شاي وقهوة'])
        ->assertCreated()
        ->assertJsonPath('data.type', 'expense')
        ->assertJsonPath('data.amount', '-120.00')
        ->assertJsonPath('data.reason', 'شاي وقهوة')
        ->assertJsonPath('data.shift_id', $shift)
        ->assertJsonPath('data.user.id', $this->cashier->id);

    expect(expectedCash($shift))->toBe('380.00');

    $audit = AuditEvent::query()->where('event', 'cash_movement.created')->sole();
    expect($audit->data)->toMatchArray(['shift_number' => 'SH-CCC-2027-000001', 'type' => 'expense', 'amount' => '-120.00'])
        ->and($audit->reason)->toBe('شاي وقهوة')
        ->and($audit->amount_minor)->toBe(-12000)
        ->and($audit->branch_id)->toBe($this->branch->id);
});

it('hands over everything in the drawer, never more', function () {
    $shift = openShiftAs($this->cashier, '300.00');

    cashOut('handover', '300.01')->assertUnprocessable()
        ->assertJsonPath('errors.amount.0.code', 'drawer_insufficient')
        ->assertJsonPath('errors.amount.0.params.available', '300.00');
    expect(expectedCash($shift))->toBe('300.00')->and(DB::table('cash_movements')->count())->toBe(0);

    cashOut('handover', '300.00')->assertCreated();
    expect(expectedCash($shift))->toBe('0.00');
});

it('refuses a cash-out with no open shift', function () {
    $this->actingAs($this->cashier, 'sanctum');

    expectCode(cashOut('expense', '10.00'), 'shift', 'shift_not_open');
});

it('lets only the holder cash out', function () {
    openShiftAs($this->cashier);
    $this->actingAs(cashier(['cash.operate', 'cash.view_all']), 'sanctum');

    cashOut('expense', '10.00')->assertForbidden()->assertJsonPath('errors.shift.0.code', 'shift_not_holder');
});

it('checks the cash-out body', function () {
    openShiftAs($this->cashier);

    expectCode(cashOut('expense', '0'), 'amount', 'min');
    expectCode(cashOut('expense', '-5'), 'amount', 'min');
    expectCode(cashOut('expense', '1.234'), 'amount', 'decimal');
    expectCode(cashOut('expense', '10', ['reason' => '  ']), 'reason', 'required');
    // The drawer's other movements come from their own documents.
    expectCode(cashOut('sale_payment', '10'), 'type', 'in');
    expectCode(cashOut('refund', '10'), 'type', 'in');
});

it('needs cash.operate to cash out', function () {
    openShiftAs($this->cashier);
    $this->actingAs(cashier(['cash.view_all']), 'sanctum');

    cashOut('expense', '10.00')->assertForbidden();
});

it('answers a retried cash-out with the movement its ref recorded', function () {
    $shift = openShiftAs($this->cashier, '100.00');
    $ref = (string) Str::ulid();

    $first = cashOut('expense', '10.00', ['client_ref' => $ref])->assertCreated()->json('data.id');
    cashOut('expense', '10.00', ['client_ref' => $ref])->assertOk()->assertJsonPath('data.id', $first);

    expect(expectedCash($shift))->toBe('90.00');
});

it('refuses a cash-out in a warehouse', function () {
    $this->branch->update(['kind' => 'warehouse']);
    $this->actingAs($this->cashier, 'sanctum');

    expectCode(cashOut('expense', '10.00'), 'branch', 'branch_not_shop');
});

it('keeps movements as written', function () {
    openShiftAs($this->cashier);
    cashOut('expense', '10.00')->assertCreated();
    $movement = CashMovement::query()->withoutGlobalScopes()->sole();

    expect(fn () => $movement->forceFill(['reason' => 'x'])->save())->toThrow(LogicException::class, 'immutable')
        ->and(fn () => $movement->delete())->toThrow(LogicException::class, 'immutable');
});

it('posts only signed amounts of the type\'s sign, inside a transaction, on a locked open shift', function () {
    openShiftAs($this->cashier);
    app(CurrentBranch::class)->set($this->branch);
    $post = app(PostCashMovement::class);
    $source = (string) Str::ulid();

    expect(fn () => DB::transaction(fn () => $post->handle(
        OpenShiftLock::forBranch($this->branch->id), CashMovementType::SalePayment, '-5.00', 'sales_invoice', $source, null,
    )))->toThrow(LogicException::class)
        ->and(fn () => DB::transaction(fn () => $post->handle(
            OpenShiftLock::forBranch($this->branch->id), CashMovementType::Expense, '0', null, null, 'x',
        )))->toThrow(LogicException::class)
        ->and(fn () => DB::transaction(fn () => $post->handle(
            OpenShiftLock::forBranch($this->branch->id), CashMovementType::Expense, '-1.001', null, null, 'x',
        )))->toThrow(LogicException::class)
        // A shift read without the lock.
        ->and(fn () => DB::transaction(fn () => $post->handle(
            CashShift::query()->sole(), CashMovementType::SalePayment, '5.00', 'sales_invoice', $source, null,
        )))->toThrow(LogicException::class);
});
