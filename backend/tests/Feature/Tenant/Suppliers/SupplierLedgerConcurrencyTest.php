<?php

declare(strict_types=1);

use App\Modules\Suppliers\Actions\PostSupplierEntry;
use App\Modules\Suppliers\Actions\SetOpeningBalance;
use App\Modules\Suppliers\Data\OpeningBalanceData;
use App\Modules\Suppliers\Enums\LedgerType;
use App\Modules\Suppliers\Models\Supplier;
use App\Shared\Http\ApiError;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Tests\Support\WithoutTenantTransaction;

// Real transactions and a second connection: no wrapping transaction, so the rows written here are deleted by hand.
uses(WithoutTenantTransaction::class);

beforeEach(function () {
    $this->supplier = Supplier::factory()->create(['code' => 'S-CONC-1']);
    $this->pay = fn () => app(PostSupplierEntry::class)->handle(
        Supplier::lockForPosting($this->supplier->id),
        LedgerType::Payment,
        '-100',
        CarbonImmutable::parse('2027-03-01'),
        null,
        'test',
        str_repeat('3', 26),
    );
});

afterEach(function () {
    DB::table('audit_events')->where('subject_id', $this->supplier->id)->delete();
    DB::table('supplier_ledger')->where('supplier_id', $this->supplier->id)->delete();
    DB::table('suppliers')->where('id', $this->supplier->id)->delete();
});

it('refuses to lock or post outside a transaction', function () {
    expect(fn () => Supplier::lockForPosting($this->supplier->id))->toThrow(LogicException::class, 'inside a transaction');

    $supplier = DB::transaction(fn () => Supplier::lockForPosting($this->supplier->id));

    expect(fn () => app(PostSupplierEntry::class)->handle(
        $supplier, LedgerType::Receipt, '1', CarbonImmutable::parse('2027-03-01'), null, 'test', str_repeat('3', 26),
    ))->toThrow(LogicException::class, 'inside a transaction')
        ->and(DB::table('supplier_ledger')->where('supplier_id', $this->supplier->id)->count())->toBe(0);
});

/** Two connections to the tenant database that give up on a lock after a second. */
function twoLedgerConnections(Closure $test): void
{
    $original = DB::getDefaultConnection();

    foreach (['first', 'second'] as $name) {
        config(["database.connections.{$name}" => config('database.connections.tenant')]);
        DB::connection($name)->statement('set session innodb_lock_wait_timeout = 1');
    }

    try {
        $test();
    } finally {
        DB::setDefaultConnection($original);

        foreach (['first', 'second'] as $name) {
            DB::connection($name)->rollBack(0);
            DB::purge($name);
        }
    }
}

function onLedger(string $connection, Closure $work): mixed
{
    DB::setDefaultConnection($connection);

    return $work();
}

it('makes a second payment wait for the first, so the balance is the ledger sum every round', function () {
    twoLedgerConnections(function (): void {
        for ($round = 1; $round <= 5; $round++) {
            [$first, $second] = $round % 2 === 1 ? ['first', 'second'] : ['second', 'first'];
            DB::connection($first)->beginTransaction();
            DB::connection($second)->beginTransaction();

            // The second's snapshot is taken before the first posts: only a locking read sees past it.
            $seen = DB::connection($second)->table('suppliers')->where('id', $this->supplier->id)->value('balance');
            onLedger($first, $this->pay);

            expect(fn () => onLedger($second, $this->pay))->toThrow(QueryException::class, 'Lock wait timeout');

            DB::connection($first)->commit();
            $entry = onLedger($second, $this->pay);
            DB::connection($second)->commit();

            $expected = number_format(-200 * $round, 2, '.', '');
            expect($seen)->toBe(number_format(-200 * ($round - 1), 2, '.', ''))
                ->and($entry->balance_after)->toBe($expected)
                ->and(DB::table('suppliers')->where('id', $this->supplier->id)->value('balance'))->toBe($expected)
                ->and((string) DB::table('supplier_ledger')->where('supplier_id', $this->supplier->id)->sum('amount'))->toBe($expected);
        }

        expect(DB::table('supplier_ledger')->where('supplier_id', $this->supplier->id)->orderBy('balance_after', 'desc')
            ->pluck('balance_after')->all())->toBe(array_map(fn (int $n) => number_format(-100 * $n, 2, '.', ''), range(1, 10)));
    });
})->group('mysql');

it('sets an opening balance once when two people send it at the same time', function () {
    $open = fn (string $amount) => app(SetOpeningBalance::class)->handle(
        $this->supplier,
        new OpeningBalanceData($amount, CarbonImmutable::parse('2027-01-01')),
    );

    twoLedgerConnections(function () use ($open): void {
        DB::connection('first')->beginTransaction();
        onLedger('first', fn () => $open('500'));

        // The second waits for the first's supplier lock (and gives up here, after the retries).
        expect(fn () => onLedger('second', fn () => $open('700')))->toThrow(QueryException::class, 'Lock wait timeout');

        DB::connection('first')->commit();

        try {
            onLedger('second', fn () => $open('700'));
            $this->fail('A second opening balance was accepted.');
        } catch (ApiError $error) {
            expect($error->errorCode)->toBe('opening_already_set');
        }

        expect(DB::table('supplier_ledger')->where('supplier_id', $this->supplier->id)->pluck('amount')->all())->toBe(['500.00'])
            ->and(DB::table('suppliers')->where('id', $this->supplier->id)->value('balance'))->toBe('500.00');
    });
})->group('mysql');
