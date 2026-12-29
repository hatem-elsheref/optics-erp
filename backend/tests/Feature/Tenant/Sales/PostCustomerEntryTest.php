<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Customers\Models\Customer;
use App\Modules\Sales\Actions\PostCustomerEntry;
use App\Modules\Sales\Enums\CustomerLedgerType;
use App\Modules\Sales\Models\CustomerLedgerEntry;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    $this->branch = Branch::factory()->create();
    $this->customer = Customer::factory()->create();
    $this->post = fn (Customer $customer, CustomerLedgerType $type = CustomerLedgerType::Invoice, string $amount = '100.00') => app(
        PostCustomerEntry::class,
    )->handle($customer, $type, $amount, CarbonImmutable::parse('2027-03-01'), $this->branch->id, 'test', str_repeat('2', 26));
});

it('writes the entry with the balance after it and keeps the customer balance', function () {
    $entry = DB::transaction(fn () => ($this->post)(Customer::lockForPosting($this->customer->id), CustomerLedgerType::Invoice, '150.25'));
    DB::transaction(fn () => ($this->post)(Customer::lockForPosting($this->customer->id), CustomerLedgerType::Payment, '-200'));

    expect($entry->balance_after)->toBe('150.25')
        ->and($entry->branch_id)->toBe($this->branch->id)
        ->and($entry->occurred_on->toDateString())->toBe('2027-03-01')
        ->and(CustomerLedgerEntry::query()->orderBy('id')->pluck('balance_after')->all())->toBe(['150.25', '-49.75'])
        ->and($this->customer->fresh()->balance)->toBe('-49.75');
    expectCustomerLedgerConsistent();
});

it('posts from the row, not from a stale instance or a rolled-back savepoint', function () {
    DB::transaction(function (): void {
        $a = Customer::lockForPosting($this->customer->id);
        $b = Customer::lockForPosting($this->customer->id);
        ($this->post)($b, CustomerLedgerType::Invoice, '100.00');
        expect(($this->post)($a, CustomerLedgerType::Invoice, '30.00')->balance_after)->toBe('130.00')
            ->and($a->balance)->toBe('130.00');

        try {
            DB::transaction(function () use ($a): void {
                ($this->post)($a, CustomerLedgerType::Invoice, '20.00');
                throw new RuntimeException('undo');
            });
        } catch (RuntimeException) {
        }

        expect(($this->post)($a, CustomerLedgerType::Payment, '-10.00')->balance_after)->toBe('120.00');
    });

    expect($this->customer->fresh()->balance)->toBe('120.00');
    expectCustomerLedgerConsistent();
});

// Outside any transaction is not reachable here: every tenant test runs inside one.
it('refuses a customer that was not locked, or whose lock has ended', function () {
    expect(fn () => DB::transaction(fn () => ($this->post)($this->customer)))->toThrow(LogicException::class, 'locked');

    $stale = DB::transaction(fn () => Customer::lockForPosting($this->customer->id));
    expect(fn () => DB::transaction(fn () => ($this->post)($stale)))->toThrow(LogicException::class, 'locked')
        ->and(CustomerLedgerEntry::query()->count())->toBe(0);
});

it('refuses an amount whose sign does not fit its type, a zero, or more than 2 places', function (
    CustomerLedgerType $type,
    string $amount,
) {
    expect(fn () => DB::transaction(fn () => ($this->post)(Customer::lockForPosting($this->customer->id), $type, $amount)))
        ->toThrow(LogicException::class)
        ->and(CustomerLedgerEntry::query()->count())->toBe(0);
})->with([
    'invoice down' => [CustomerLedgerType::Invoice, '-1'],
    'payment up' => [CustomerLedgerType::Payment, '1'],
    'payment void down' => [CustomerLedgerType::PaymentVoid, '-1'],
    'return up' => [CustomerLedgerType::Return, '1'],
    'refund down' => [CustomerLedgerType::Refund, '-1'],
    'zero' => [CustomerLedgerType::Opening, '0.00'],
    'three places' => [CustomerLedgerType::Invoice, '1.005'],
]);

it('takes either sign for an opening and keeps ledger rows exactly as written', function () {
    DB::transaction(fn () => ($this->post)(Customer::lockForPosting($this->customer->id), CustomerLedgerType::Opening, '-5.00'));
    $entry = DB::transaction(fn () => ($this->post)(Customer::lockForPosting($this->customer->id), CustomerLedgerType::Refund, '5.00'));

    expect(fn () => $entry->update(['amount' => '1.00']))->toThrow(LogicException::class, 'immutable')
        ->and(fn () => $entry->delete())->toThrow(LogicException::class, 'immutable')
        ->and($entry->fresh()->amount)->toBe('5.00')
        ->and($this->customer->fresh()->balance)->toBe('0.00');
});
