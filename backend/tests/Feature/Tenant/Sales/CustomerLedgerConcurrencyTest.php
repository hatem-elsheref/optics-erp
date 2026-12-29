<?php

declare(strict_types=1);

use App\Modules\Customers\Models\Customer;
use App\Modules\Sales\Actions\PostCustomerEntry;
use App\Modules\Sales\Actions\SetCustomerOpeningBalance;
use App\Modules\Sales\Data\CustomerOpeningData;
use App\Modules\Sales\Enums\CustomerLedgerType;
use App\Shared\Http\ApiError;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Tests\Support\WithoutTenantTransaction;

// Real transactions and a second connection: no wrapping transaction, so the rows written here are deleted by hand.
uses(WithoutTenantTransaction::class);

beforeEach(function () {
    $this->customer = Customer::factory()->create(['code' => 'C-CONC-1']);
    $this->pay = fn () => app(PostCustomerEntry::class)->handle(
        Customer::lockForPosting($this->customer->id),
        CustomerLedgerType::Payment,
        '-100',
        CarbonImmutable::parse('2027-03-01'),
        null,
        'test',
        str_repeat('3', 26),
    );
});

afterEach(function () {
    DB::table('audit_events')->where('subject_id', $this->customer->id)->delete();
    DB::table('customer_ledger')->where('customer_id', $this->customer->id)->delete();
    DB::table('customers')->where('id', $this->customer->id)->delete();
    DB::table('users')->where('id', $this->customer->created_by)->delete();
    DB::table('branches')->where('id', $this->customer->created_branch_id)->delete();
});

it('refuses to lock or post outside a transaction', function () {
    expect(fn () => Customer::lockForPosting($this->customer->id))->toThrow(LogicException::class, 'inside a transaction');

    $customer = DB::transaction(fn () => Customer::lockForPosting($this->customer->id));

    expect(fn () => app(PostCustomerEntry::class)->handle(
        $customer, CustomerLedgerType::Invoice, '1', CarbonImmutable::parse('2027-03-01'), null, 'test', str_repeat('3', 26),
    ))->toThrow(LogicException::class, 'inside a transaction')
        ->and(DB::table('customer_ledger')->where('customer_id', $this->customer->id)->count())->toBe(0);
});

it('makes a second post wait for the first, so the balance is the ledger sum every round', function () {
    twoLedgerConnections(function (): void {
        for ($round = 1; $round <= 5; $round++) {
            [$first, $second] = $round % 2 === 1 ? ['first', 'second'] : ['second', 'first'];
            DB::connection($first)->beginTransaction();
            DB::connection($second)->beginTransaction();

            // The second's snapshot is taken before the first posts: only a locking read sees past it.
            $seen = DB::connection($second)->table('customers')->where('id', $this->customer->id)->value('balance');
            onLedger($first, $this->pay);

            // Taking the customer already waits, before anything is posted.
            expect(fn () => onLedger($second, fn () => Customer::lockForPosting($this->customer->id)))
                ->toThrow(QueryException::class, 'Lock wait timeout')
                ->and(fn () => onLedger($second, $this->pay))->toThrow(QueryException::class, 'Lock wait timeout');

            DB::connection($first)->commit();
            $entry = onLedger($second, $this->pay);
            DB::connection($second)->commit();

            $expected = number_format(-200 * $round, 2, '.', '');
            expect($seen)->toBe(number_format(-200 * ($round - 1), 2, '.', ''))
                ->and($entry->balance_after)->toBe($expected)
                ->and(DB::table('customers')->where('id', $this->customer->id)->value('balance'))->toBe($expected)
                ->and((string) DB::table('customer_ledger')->where('customer_id', $this->customer->id)->sum('amount'))->toBe($expected);
        }

        expect(DB::table('customer_ledger')->where('customer_id', $this->customer->id)->orderBy('balance_after', 'desc')
            ->pluck('balance_after')->all())->toBe(array_map(fn (int $n) => number_format(-100 * $n, 2, '.', ''), range(1, 10)));
    });
})->group('mysql');

it('sets an opening balance once when two people send it at the same time', function () {
    $open = fn (string $amount) => app(SetCustomerOpeningBalance::class)->handle(
        $this->customer,
        new CustomerOpeningData($amount, CarbonImmutable::parse('2027-01-01')),
    );

    twoLedgerConnections(function () use ($open): void {
        DB::connection('first')->beginTransaction();
        onLedger('first', fn () => $open('500'));

        // The second waits for the first's customer lock (and gives up here, after the retries).
        expect(fn () => onLedger('second', fn () => $open('700')))->toThrow(QueryException::class, 'Lock wait timeout');

        DB::connection('first')->commit();

        try {
            onLedger('second', fn () => $open('700'));
            $this->fail('A second opening balance was accepted.');
        } catch (ApiError $error) {
            expect($error->errorCode)->toBe('opening_already_set');
        }

        expect(DB::table('customer_ledger')->where('customer_id', $this->customer->id)->pluck('amount')->all())->toBe(['500.00'])
            ->and(DB::table('customers')->where('id', $this->customer->id)->value('balance'))->toBe('500.00');
    });
})->group('mysql');

it('reads the opening flag past an older snapshot, so a second opening is refused', function () {
    $open = fn (string $amount) => app(SetCustomerOpeningBalance::class)->handle(
        $this->customer,
        new CustomerOpeningData($amount, CarbonImmutable::parse('2027-01-01')),
    );

    twoLedgerConnections(function () use ($open): void {
        // The second's transaction sees the customer before the first sets the opening (REPEATABLE READ keeps it).
        DB::connection('second')->beginTransaction();
        expect(DB::connection('second')->table('customers')->where('id', $this->customer->id)->value('opening_balance_set'))
            ->toBe(0);

        onLedger('first', fn () => $open('500'));

        try {
            onLedger('second', fn () => $open('700'));
            $this->fail('A second opening balance was accepted.');
        } catch (ApiError $error) {
            expect($error->errorCode)->toBe('opening_already_set');
        }

        DB::connection('second')->commit();

        expect(DB::table('customer_ledger')->where('customer_id', $this->customer->id)->pluck('amount')->all())->toBe(['500.00']);
    });
})->group('mysql');
