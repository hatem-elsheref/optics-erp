<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Cash\Actions\CloseShift;
use App\Modules\Cash\Actions\OpenShift;
use App\Modules\Cash\Actions\RecordCashOut;
use App\Modules\Cash\Data\CashOutData;
use App\Modules\Cash\Data\CloseShiftData;
use App\Modules\Cash\Data\OpenShiftData;
use App\Modules\Cash\Enums\CashMovementType;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Http\ApiError;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Tests\Support\WithoutTenantTransaction;

// Real transactions on two connections (Review Focus 2): no wrapping transaction, so rows are deleted by hand.
uses(WithoutTenantTransaction::class);

beforeEach(function () {
    $this->branch = Branch::factory()->create(['code' => 'CRACE']);
    $this->user = cashier();
    $this->actingAs($this->user);
    app(CurrentBranch::class)->set($this->branch);
    $this->shift = app(OpenShift::class)->handle(new OpenShiftData('500.00'), $this->user)->id;
    $this->cashOut = fn () => app(RecordCashOut::class)->handle(
        new CashOutData(CashMovementType::Expense, '120.00', 'كهرباء'), $this->user,
    );
    $this->close = fn () => app(CloseShift::class)->handle($this->shift, new CloseShiftData('380.00', null), $this->user);
});

afterEach(function () {
    DB::setDefaultConnection('tenant');
    $shifts = DB::table('cash_shifts')->where('branch_id', $this->branch->id)->pluck('id');
    $movements = DB::table('cash_movements')->whereIn('shift_id', $shifts)->pluck('id');
    DB::table('audit_events')->whereIn('subject_id', [...$shifts, ...$movements])->delete();
    DB::table('cash_movements')->whereIn('id', $movements)->delete();
    DB::table('cash_shifts')->whereIn('id', $shifts)->delete();
    DB::table('document_sequences')->where('branch_id', $this->branch->id)->delete();
    DB::table('branch_user')->where('user_id', $this->user->id)->delete();
    DB::table('users')->where('id', $this->user->id)->delete();
    DB::table('roles')->where('id', $this->user->role_id)->delete();
    DB::table('branches')->where('id', $this->branch->id)->delete();
    app(CurrentBranch::class)->clear();
});

it('makes a close wait for a cash-out in flight, then count it', function () {
    twoLedgerConnections(function (): void {
        DB::connection('first')->beginTransaction();
        onLedger('first', $this->cashOut);

        // The close needs the shift row the cash-out holds.
        expect(fn () => onLedger('second', $this->close))->toThrow(QueryException::class, 'Lock wait timeout');

        DB::connection('first')->commit();
        onLedger('second', $this->close);
    });

    expect(DB::table('cash_shifts')->where('id', $this->shift)->first(['status', 'expected_cash', 'difference']))
        ->toEqual((object) ['status' => 'closed', 'expected_cash' => '380.00', 'difference' => '0.00']);
    expectDrawerConsistent();
})->group('mysql');

it('refuses a cash-out that waited for a close: it never lands in a closed shift', function () {
    twoLedgerConnections(function (): void {
        DB::connection('first')->beginTransaction();
        onLedger('first', $this->close);

        expect(fn () => onLedger('second', $this->cashOut))->toThrow(QueryException::class, 'Lock wait timeout');

        DB::connection('first')->commit();

        try {
            onLedger('second', $this->cashOut);
            $this->fail('The cash-out went through after the close.');
        } catch (ApiError $refused) {
            expect($refused->errorCode)->toBe('shift_not_open');
        }
    });

    expect(DB::table('cash_movements')->where('shift_id', $this->shift)->count())->toBe(0)
        ->and(DB::table('cash_shifts')->where('id', $this->shift)->value('expected_cash'))->toBe('500.00');
    expectDrawerConsistent();
})->group('mysql');
