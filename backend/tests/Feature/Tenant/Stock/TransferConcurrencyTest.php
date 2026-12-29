<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Stock\Actions\CancelTransfer;
use App\Modules\Stock\Actions\ReceiveTransfer;
use App\Modules\Stock\Actions\SendTransfer;
use App\Modules\Stock\Data\TransferData;
use App\Modules\Stock\Data\TransferLineData;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Http\ApiError;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Tests\Support\WithoutTenantTransaction;

// Real transactions and a second connection: no wrapping transaction, so the rows written here are deleted by hand.
uses(WithoutTenantTransaction::class);

beforeEach(function () {
    $this->branch = Branch::factory()->create(['code' => 'TRA']);
    $this->other = Branch::factory()->create(['code' => 'TRB']);
    $this->user = stockClerk(['products.view', 'stock.transfer'], [$this->branch, $this->other]);
    $this->variant = shelfVariant('V-CONC-T');
    $this->actingAs($this->user);
    stockUp($this->branch, $this->variant, 5, '10');
    app(CurrentBranch::class)->set($this->branch);
    $this->transfer = app(SendTransfer::class)->handle(
        new TransferData($this->other->id, null, [new TransferLineData($this->variant->id, 3)]),
        $this->user,
    )->id;
});

afterEach(function () {
    DB::setDefaultConnection('tenant');
    $branches = [$this->branch->id, $this->other->id];
    DB::table('audit_events')->where('subject_id', $this->transfer)->delete();
    DB::table('stock_movements')->whereIn('branch_id', $branches)->delete();
    DB::table('stock_levels')->whereIn('branch_id', $branches)->delete();
    DB::table('stock_transfer_lines')->where('stock_transfer_id', $this->transfer)->delete();
    DB::table('stock_transfers')->where('id', $this->transfer)->delete();
    DB::table('document_sequences')->whereIn('branch_id', $branches)->delete();
    DB::table('product_variants')->where('id', $this->variant->id)->delete();
    DB::table('products')->where('id', $this->variant->product_id)->delete();
    DB::table('branch_user')->where('user_id', $this->user->id)->delete();
    DB::table('users')->where('id', $this->user->id)->delete();
    DB::table('roles')->where('id', $this->user->role_id)->delete();
    DB::table('branches')->whereIn('id', $branches)->delete();
    app(CurrentBranch::class)->clear();
});

/** The second step waits for the first's lock on the transfer row, gives up, and once the first commits is refused. */
function raceOnTransfer(Closure $first, Closure $second): void
{
    twoLedgerConnections(function () use ($first, $second): void {
        DB::connection('first')->beginTransaction();
        onLedger('first', $first);

        // It waits at its first lock, the transfer row, before touching any stock.
        expect(fn () => onLedger('second', $second))->toThrow(function (QueryException $e): void {
            expect($e->getMessage())->toContain('Lock wait timeout')
                ->and($e->getSql())->toStartWith('select * from `stock_transfers`')->toEndWith('for update');
        });

        DB::connection('first')->commit();

        try {
            onLedger('second', $second);
            test()->fail('The transfer took two steps.');
        } catch (ApiError $error) {
            expect([$error->field, $error->errorCode])->toBe(['transfer', 'not_in_transit']);
        }
    });
}

it('receives a transfer once when two people receive it at the same time', function () {
    app(CurrentBranch::class)->set($this->other);
    $receive = fn () => app(ReceiveTransfer::class)->handle($this->transfer, $this->user);

    raceOnTransfer($receive, $receive);

    expect(DB::table('stock_movements')->where(['source_id' => $this->transfer, 'type' => 'transfer_in'])->count())->toBe(1)
        ->and(DB::table('stock_levels')->where('branch_id', $this->other->id)->value('quantity'))->toBe(3)
        ->and(DB::table('stock_transfers')->where('id', $this->transfer)->value('status'))->toBe('received');
    expectStockConsistent();
});

it('either receives or cancels when both happen at the same time, never both', function () {
    $receive = function () {
        app(CurrentBranch::class)->set($this->other);

        return app(ReceiveTransfer::class)->handle($this->transfer, $this->user);
    };
    $cancel = function () {
        app(CurrentBranch::class)->set($this->branch);

        return app(CancelTransfer::class)->handle($this->transfer, $this->user);
    };

    raceOnTransfer($cancel, $receive);

    expect(DB::table('stock_levels')->where('branch_id', $this->branch->id)->value('quantity'))->toBe(5)
        ->and(DB::table('stock_levels')->where('branch_id', $this->other->id)->count())->toBe(0)
        ->and(DB::table('stock_transfers')->where('id', $this->transfer)->value('status'))->toBe('cancelled');
    expectStockConsistent();
});
