<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Suppliers\Actions\PostSupplierEntry;
use App\Modules\Suppliers\Enums\LedgerType;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Models\SupplierLedgerEntry;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    $this->branch = Branch::factory()->create();
    $this->supplier = Supplier::factory()->create();
    $this->post = fn (Supplier $supplier, LedgerType $type = LedgerType::Receipt, string $amount = '100.00') => app(
        PostSupplierEntry::class,
    )->handle($supplier, $type, $amount, CarbonImmutable::parse('2027-03-01'), $this->branch->id, 'test', str_repeat('2', 26));
});

it('writes the entry with the balance after it and keeps the supplier balance', function () {
    $entry = DB::transaction(fn () => ($this->post)(Supplier::lockForPosting($this->supplier->id), LedgerType::Receipt, '150.25'));
    DB::transaction(fn () => ($this->post)(Supplier::lockForPosting($this->supplier->id), LedgerType::Payment, '-200'));

    expect($entry->balance_after)->toBe('150.25')
        ->and($entry->branch_id)->toBe($this->branch->id)
        ->and($entry->occurred_on->toDateString())->toBe('2027-03-01')
        ->and(SupplierLedgerEntry::query()->orderBy('id')->pluck('balance_after')->all())->toBe(['150.25', '-49.75'])
        ->and($this->supplier->fresh()->balance)->toBe('-49.75');
    expectLedgerConsistent();
});

it('posts from the row, not from a stale instance locked twice in one transaction', function () {
    DB::transaction(function (): void {
        $a = Supplier::lockForPosting($this->supplier->id);
        $b = Supplier::lockForPosting($this->supplier->id);
        ($this->post)($b, LedgerType::Receipt, '100.00');
        $entry = ($this->post)($a, LedgerType::Receipt, '30.00');

        expect($entry->balance_after)->toBe('130.00')->and($a->balance)->toBe('130.00');
    });

    expect($this->supplier->fresh()->balance)->toBe('130.00');
    expectLedgerConsistent();
});

it('posts from the row after a savepoint that posted was rolled back', function () {
    DB::transaction(function (): void {
        $supplier = Supplier::lockForPosting($this->supplier->id);
        ($this->post)($supplier, LedgerType::Receipt, '50.00');

        try {
            DB::transaction(function () use ($supplier): void {
                ($this->post)($supplier, LedgerType::Receipt, '20.00');
                throw new RuntimeException('undo');
            });
        } catch (RuntimeException) {
        }

        // The instance still says 70.00; the row says 50.00.
        expect(($this->post)($supplier, LedgerType::Payment, '-10.00')->balance_after)->toBe('40.00');
    });

    expect($this->supplier->fresh()->balance)->toBe('40.00');
    expectLedgerConsistent();
});

it('refuses a supplier that was not locked, or whose lock has ended', function () {
    expect(fn () => DB::transaction(fn () => ($this->post)($this->supplier)))->toThrow(LogicException::class, 'locked');

    // Locked in a transaction that has committed: the lock went with it.
    $stale = DB::transaction(fn () => Supplier::lockForPosting($this->supplier->id));
    expect(fn () => DB::transaction(fn () => ($this->post)($stale)))->toThrow(LogicException::class, 'locked');

    // Or rolled back.
    $rolledBack = null;
    try {
        DB::transaction(function () use (&$rolledBack): void {
            $rolledBack = Supplier::lockForPosting($this->supplier->id);
            throw new RuntimeException('undo');
        });
    } catch (RuntimeException) {
    }
    expect(fn () => DB::transaction(fn () => ($this->post)($rolledBack)))->toThrow(LogicException::class, 'locked')
        ->and(SupplierLedgerEntry::query()->count())->toBe(0);
});

it('refuses an amount whose sign does not fit its type, a zero, or more than 2 places', function (LedgerType $type, string $amount) {
    expect(fn () => DB::transaction(fn () => ($this->post)(Supplier::lockForPosting($this->supplier->id), $type, $amount)))
        ->toThrow(LogicException::class)
        ->and(SupplierLedgerEntry::query()->count())->toBe(0);
})->with([
    'receipt down' => [LedgerType::Receipt, '-1'],
    'receipt void up' => [LedgerType::ReceiptVoid, '1'],
    'return up' => [LedgerType::Return, '1'],
    'payment up' => [LedgerType::Payment, '1'],
    'payment void down' => [LedgerType::PaymentVoid, '-1'],
    'zero' => [LedgerType::Opening, '0.00'],
    'three places' => [LedgerType::Receipt, '1.005'],
]);

it('keeps ledger rows exactly as written', function () {
    $entry = DB::transaction(fn () => ($this->post)(Supplier::lockForPosting($this->supplier->id)));

    expect(fn () => $entry->update(['amount' => '1.00']))->toThrow(LogicException::class, 'immutable')
        ->and(fn () => $entry->delete())->toThrow(LogicException::class, 'immutable')
        ->and($entry->fresh()->amount)->toBe('100.00');
});
