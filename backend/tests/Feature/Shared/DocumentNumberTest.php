<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Documents\AllocateDocumentNumber;
use App\Shared\Documents\DocumentNumber;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Tests\Support\UsesTenant;
use Tests\Support\WithoutTenantTransaction;

// Real transactions and a second connection: no wrapping transaction, so the rows written here are deleted by hand.
uses(UsesTenant::class, WithoutTenantTransaction::class);

beforeEach(function () {
    $this->maadi = Branch::create(['code' => 'DOC-MAADI', 'name' => 'Maadi']);
    $this->nasr = Branch::create(['code' => 'DOC-NASR', 'name' => 'Nasr City']);
    app(CurrentBranch::class)->set($this->maadi);

    $this->allocate = fn (string $on = '2027-03-01'): int => DB::transaction(
        fn (): int => app(AllocateDocumentNumber::class)->handle('customer', CarbonImmutable::parse($on, 'Africa/Cairo'), true),
    );
});

afterEach(function () {
    $ids = [$this->maadi->id, $this->nasr->id];
    DB::table('document_sequences')->whereIn('branch_id', [...$ids, str_repeat('0', 26)])->delete();
    Branch::whereKey($ids)->delete();
});

it('allocates one shop-wide sequence across branches', function () {
    expect(($this->allocate)())->toBe(1);

    app(CurrentBranch::class)->set($this->nasr);

    expect(($this->allocate)())->toBe(2)
        ->and(DB::table('document_sequences')->pluck('branch_id')->all())->toBe([str_repeat('0', 26)]);
});

it('allocates shop-wide without an active branch', function () {
    app(CurrentBranch::class)->clear();

    expect(($this->allocate)())->toBe(1);
});

it('keeps the shop-wide sequence apart from a branch sequence of the same type', function () {
    $perBranch = fn (): int => DB::transaction(
        fn (): int => app(AllocateDocumentNumber::class)->handle('customer', CarbonImmutable::parse('2027-03-01')),
    );

    expect([($this->allocate)(), $perBranch(), ($this->allocate)()])->toBe([1, 1, 2]);
});

it('restarts each year', function () {
    expect(($this->allocate)('2027-12-31 23:00'))->toBe(1)
        ->and(($this->allocate)('2028-01-01'))->toBe(1)
        ->and(($this->allocate)('2027-12-31 23:00'))->toBe(2);
});

it('refuses to allocate shop-wide outside a transaction', function () {
    expect(fn () => app(AllocateDocumentNumber::class)->handle('customer', CarbonImmutable::parse('2027-03-01'), true))
        ->toThrow(LogicException::class)
        ->and(DB::table('document_sequences')->count())->toBe(0);
});

it('never hands the same number to concurrent callers', function () {
    $original = DB::getDefaultConnection();

    foreach (['first', 'second'] as $name) {
        config(["database.connections.{$name}" => config('database.connections.tenant')]);
        DB::connection($name)->statement('set session innodb_lock_wait_timeout = 1');
    }

    $allocateOn = function (string $name): int {
        DB::setDefaultConnection($name);

        return app(AllocateDocumentNumber::class)->handle('customer', CarbonImmutable::parse('2027-03-01'), true);
    };

    $numbers = [];

    try {
        // While the first transaction holds the number, the second has to wait (here: until it gives up).
        DB::connection('first')->beginTransaction();
        DB::connection('second')->beginTransaction();
        $numbers[] = $allocateOn('first');

        expect(fn () => $allocateOn('second'))->toThrow(QueryException::class, 'Lock wait timeout');

        DB::connection('first')->commit();
        DB::connection('second')->rollBack();

        for ($i = 0; $i < 39; $i++) {
            $name = $i % 2 === 0 ? 'second' : 'first';
            DB::connection($name)->beginTransaction();
            $numbers[] = $allocateOn($name);
            DB::connection($name)->commit();
        }

        expect($numbers)->toBe(range(1, 40));
    } finally {
        DB::setDefaultConnection($original);

        foreach (['first', 'second'] as $name) {
            DB::connection($name)->rollBack(0);
            DB::purge($name);
        }
    }
})->group('mysql');

it('reserves blocks that never overlap', function () {
    $original = DB::getDefaultConnection();

    foreach (['first', 'second'] as $name) {
        config(["database.connections.{$name}" => config('database.connections.tenant')]);
        DB::connection($name)->statement('set session innodb_lock_wait_timeout = 1');
    }

    $reserveOn = function (string $name, int $count): int {
        DB::setDefaultConnection($name);

        return app(AllocateDocumentNumber::class)->reserve('variant', CarbonImmutable::parse('2000-01-01'), true, $count);
    };

    try {
        DB::connection('first')->beginTransaction();
        DB::connection('second')->beginTransaction();
        expect($reserveOn('first', 1000))->toBe(1);

        expect(fn () => $reserveOn('second', 5))->toThrow(QueryException::class, 'Lock wait timeout');

        DB::connection('first')->commit();
        DB::connection('second')->rollBack();

        DB::connection('second')->beginTransaction();
        expect($reserveOn('second', 5))->toBe(1001)
            ->and($reserveOn('second', 1))->toBe(1006);
        DB::connection('second')->commit();
    } finally {
        DB::setDefaultConnection($original);

        foreach (['first', 'second'] as $name) {
            DB::connection($name)->rollBack(0);
            DB::purge($name);
        }
    }
})->group('mysql');

it('refuses to reserve nothing', function () {
    DB::transaction(fn () => app(AllocateDocumentNumber::class)->reserve('variant', CarbonImmutable::parse('2000-01-01'), true, 0));
})->throws(InvalidArgumentException::class);

it('formats document numbers', function () {
    expect(DocumentNumber::customer(2027, 123))->toBe('C-2027-000123')
        ->and(DocumentNumber::prescription('maadi', 2027, 45))->toBe('RX-MAADI-2027-000045')
        ->and(DocumentNumber::customer(2027, 1234567))->toBe('C-2027-1234567');
});
