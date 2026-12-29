<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Branches\Models\Branch;
use App\Modules\Cash\Models\CashShift;
use Carbon\CarbonImmutable;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'CCC']);
    $this->cashier = cashier();
});

afterEach(fn () => expectDrawerConsistent());

it('opens a shift with a float and a number, held by the opener, audited', function () {
    $this->actingAs($this->cashier, 'sanctum');

    $response = cashWrite('/shifts', ['opening_float' => '500'])
        ->assertCreated()
        ->assertJsonPath('data.number', 'SH-CCC-2027-000001')
        ->assertJsonPath('data.status', 'open')
        ->assertJsonPath('data.opening_float', '500.00')
        ->assertJsonPath('data.expected_cash', '500.00')
        ->assertJsonPath('data.holder.id', $this->cashier->id)
        ->assertJsonPath('data.counted_cash', null)
        ->assertJsonPath('data.difference', null);

    // The float is the opening balance, not a movement.
    expect(DB::table('cash_movements')->where('shift_id', $response->json('data.id'))->count())->toBe(0)
        ->and(DB::table('cash_shifts')->where('id', $response->json('data.id'))->value('opened_by'))->toBe($this->cashier->id);

    $audit = AuditEvent::query()->where('event', 'cash_shift.opened')->sole();
    expect($audit->data)->toMatchArray(['number' => 'SH-CCC-2027-000001', 'opening_float' => '500.00'])
        ->and($audit->branch_id)->toBe($this->branch->id);
});

it('opens with an empty drawer, and refuses a negative or over-precise float', function () {
    $this->actingAs($this->cashier, 'sanctum');

    expectCode(cashWrite('/shifts', ['opening_float' => '-1']), 'opening_float', 'min');
    expectCode(cashWrite('/shifts', ['opening_float' => '1.005']), 'opening_float', 'decimal');
    expectCode(cashWrite('/shifts', []), 'opening_float', 'required');

    cashWrite('/shifts', ['opening_float' => '0'])->assertCreated()->assertJsonPath('data.expected_cash', '0.00');
});

it('keeps one open shift per branch, any cashier, while other branches open their own', function () {
    openShiftAs($this->cashier);

    $this->actingAs(cashier(), 'sanctum');
    expectCode(cashWrite('/shifts', ['opening_float' => '100']), 'shift', 'shift_already_open');

    $this->branch = Branch::factory()->create(['code' => 'DDD']);
    $this->actingAs(cashier(), 'sanctum');
    cashWrite('/shifts', ['opening_float' => '100'])->assertCreated()->assertJsonPath('data.number', 'SH-DDD-2027-000001');
});

it('backs the one-open-shift rule with a unique index', function () {
    openShiftAs($this->cashier);
    $open = (array) DB::table('cash_shifts')->sole();

    expect(fn () => DB::table('cash_shifts')->insert([
        ...collect($open)->except(['id', 'number', 'open_branch'])->all(),
        'id' => (string) Str::ulid(), 'number' => 'SH-CCC-2027-999999',
    ]))->toThrow(UniqueConstraintViolationException::class);
});

it('refuses a shift in a warehouse', function () {
    $this->branch->update(['kind' => 'warehouse']);
    $this->actingAs($this->cashier, 'sanctum');

    expectCode(cashWrite('/shifts', ['opening_float' => '0']), 'branch', 'branch_not_shop');
    expect(DB::table('cash_shifts')->count())->toBe(0);
});

it('needs cash.operate to open', function () {
    $this->actingAs(cashier(['customers.view']), 'sanctum');

    cashWrite('/shifts', ['opening_float' => '0'])->assertForbidden();
});

it('answers a retried open with the shift its ref already opened', function () {
    $this->actingAs($this->cashier, 'sanctum');
    $ref = (string) Str::ulid();

    $first = cashWrite('/shifts', ['opening_float' => '50', 'client_ref' => $ref])->assertCreated()->json('data.id');
    cashWrite('/shifts', ['opening_float' => '50', 'client_ref' => strtoupper($ref)])->assertOk()->assertJsonPath('data.id', $first);

    expect(DB::table('cash_shifts')->count())->toBe(1);
});

it('closes: expected is the float plus cash movements, the difference is counted − expected, audited', function () {
    $id = openShiftAs($this->cashier, '500.00');
    cashIn('250.25');
    cashOut('expense', '120.00')->assertCreated();

    cashWrite("/shifts/{$id}/close", ['counted_cash' => '614.75', 'close_note' => 'ناقص فكة'])
        ->assertOk()
        ->assertJsonPath('data.status', 'closed')
        ->assertJsonPath('data.expected_cash', '630.25')
        ->assertJsonPath('data.counted_cash', '614.75')
        ->assertJsonPath('data.difference', '-15.50')
        ->assertJsonPath('data.closed_by.id', $this->cashier->id)
        ->assertJsonPath('data.close_note', 'ناقص فكة');

    $audit = AuditEvent::query()->where('event', 'cash_shift.closed')->sole();
    expect($audit->data)->toMatchArray([
        'number' => 'SH-CCC-2027-000001', 'expected_cash' => '630.25', 'counted_cash' => '614.75', 'difference' => '-15.50',
        'forced' => false,
    ])->and($audit->reason)->toBe('ناقص فكة');

    // The branch may open again: the counted cash is usually the next float.
    cashWrite('/shifts', ['opening_float' => '614.75'])->assertCreated()->assertJsonPath('data.number', 'SH-CCC-2027-000002');
});

it('records a surplus as a positive difference', function () {
    $id = openShiftAs($this->cashier, '100.00');

    cashWrite("/shifts/{$id}/close", ['counted_cash' => '105'])->assertOk()->assertJsonPath('data.difference', '5.00');
});

it('refuses closing twice', function () {
    $id = openShiftAs($this->cashier);
    cashWrite("/shifts/{$id}/close", ['counted_cash' => '500'])->assertOk();

    expectCode(cashWrite("/shifts/{$id}/close", ['counted_cash' => '500']), 'shift', 'shift_closed');
});

it('lets only the holder close, or a manager with cash.view_all (a forced close)', function () {
    $id = openShiftAs($this->cashier);

    $this->actingAs(cashier(), 'sanctum');
    cashWrite("/shifts/{$id}/close", ['counted_cash' => '500'])
        ->assertForbidden()->assertJsonPath('errors.shift.0.code', 'shift_not_holder');

    $manager = cashier(['cash.view_all']);
    $this->actingAs($manager, 'sanctum');
    cashWrite("/shifts/{$id}/close", ['counted_cash' => '500'])->assertOk()->assertJsonPath('data.closed_by.id', $manager->id);

    expect(AuditEvent::query()->where('event', 'cash_shift.closed')->sole()->data['forced'])->toBeTrue();
});

it('finds no shift of another branch', function () {
    $id = openShiftAs($this->cashier);
    $this->branch = Branch::factory()->create();
    $this->actingAs(cashier(['cash.view_all']), 'sanctum');

    cashWrite("/shifts/{$id}/close", ['counted_cash' => '500'])->assertNotFound();
    cashGet("/shifts/{$id}")->assertNotFound();
});

it('never changes a closed shift, nor deletes one', function () {
    $id = openShiftAs($this->cashier);
    cashWrite("/shifts/{$id}/close", ['counted_cash' => '500'])->assertOk();
    $shift = CashShift::query()->withoutGlobalScopes()->findOrFail($id);

    expect(fn () => $shift->forceFill(['close_note' => 'later'])->save())->toThrow(LogicException::class, 'immutable')
        ->and(fn () => $shift->delete())->toThrow(LogicException::class, 'immutable');
});

it('lets an open shift change only by its movements and its close', function () {
    $shift = CashShift::query()->withoutGlobalScopes()->findOrFail(openShiftAs($this->cashier));

    expect(fn () => $shift->forceFill(['opening_float' => '1.00'])->save())->toThrow(LogicException::class, 'immutable')
        ->and(fn () => $shift->delete())->toThrow(LogicException::class, 'immutable');
});

it('shows the current shift, or null when the branch has none', function () {
    $this->actingAs($this->cashier, 'sanctum');
    cashGet('/shifts/current')->assertOk()->assertExactJson(['data' => null]);

    $id = openShiftAs($this->cashier);
    cashGet('/shifts/current')->assertOk()->assertJsonPath('data.id', $id)->assertJsonPath('data.expected_cash', '500.00');

    // Another cashier sees that the drawer is taken, by whom, but not what it holds.
    $this->actingAs(cashier(), 'sanctum');
    $other = cashGet('/shifts/current')->assertOk()->assertJsonPath('data.holder.id', $this->cashier->id);
    expect($other->json('data'))->not->toHaveKeys(['expected_cash', 'opening_float']);
});

it('shows a shift report: totals by type and its movements', function () {
    $id = openShiftAs($this->cashier, '200.00');
    cashIn('80.00');
    cashOut('handover', '50.00', ['reason' => 'للخزنة'])->assertCreated();

    $report = cashGet("/shifts/{$id}")->assertOk()
        ->assertJsonPath('data.expected_cash', '230.00')
        ->assertJsonPath('data.totals', ['sale_payment' => '80.00', 'handover' => '-50.00'])
        ->assertJsonCount(2, 'data.movements')
        ->assertJsonPath('data.movements.1.type', 'handover')
        ->assertJsonPath('data.movements.1.amount', '-50.00')
        ->assertJsonPath('data.movements.1.reason', 'للخزنة')
        ->assertJsonPath('data.movements.1.user.id', $this->cashier->id);

    expect($report->json('data.movements.0.source.type'))->toBe('sales_invoice');
});

it('lists every shift of the branch with cash.view_all, else only those the person held', function () {
    $first = openShiftAs($this->cashier);
    cashWrite("/shifts/{$first}/close", ['counted_cash' => '500'])->assertOk();
    $other = cashier();
    $second = openShiftAs($other);

    $this->actingAs($this->cashier, 'sanctum');
    cashGet('/shifts')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $first)
        ->assertJsonPath('meta.total', 1);
    cashGet("/shifts/{$second}")->assertNotFound();

    $this->actingAs(cashier(['cash.view_all']), 'sanctum');
    cashGet('/shifts')->assertOk()->assertJsonPath('data.0.id', $second)->assertJsonPath('data.1.id', $first)
        ->assertJsonPath('meta.total', 2);
    cashGet('/shifts?status=closed')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $first);
    cashGet("/shifts/{$second}")->assertOk();
});

it('needs cash.operate or cash.view_all to read shifts', function () {
    $this->actingAs(cashier(['customers.view']), 'sanctum');

    cashGet('/shifts')->assertForbidden();
    cashGet('/shifts/current')->assertForbidden();
});
