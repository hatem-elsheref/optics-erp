<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Branching\MissingBranchContext;
use App\Shared\Documents\AllocateDocumentNumber;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Tests\Support\WithoutTenantTransaction;

// Real transactions and a second connection: no wrapping transaction, so the rows written here are deleted by hand.
uses(WithoutTenantTransaction::class);

beforeEach(function () {
    $this->maadi = Branch::create(['code' => 'SEQ-MAADI', 'name' => 'Maadi']);
    $this->nasr = Branch::create(['code' => 'SEQ-NASR', 'name' => 'Nasr City']);
    app(CurrentBranch::class)->set($this->maadi);

    $this->allocate = fn (string $type = 'invoice', string $on = '2027-03-01'): int => DB::transaction(
        fn (): int => app(AllocateDocumentNumber::class)->handle($type, CarbonImmutable::parse($on)),
    );
});

afterEach(function () {
    $ids = [$this->maadi->id, $this->nasr->id];
    DB::table('document_sequences')->whereIn('branch_id', $ids)->delete();
    Branch::whereKey($ids)->delete();
});

it('numbers 1, 2, 3 per branch, type and year', function () {
    expect([($this->allocate)(), ($this->allocate)(), ($this->allocate)()])->toBe([1, 2, 3])
        ->and(($this->allocate)('job_order'))->toBe(1);

    app(CurrentBranch::class)->set($this->nasr);

    expect(($this->allocate)())->toBe(1);

    app(CurrentBranch::class)->set($this->maadi);

    expect(($this->allocate)())->toBe(4);
});

it('starts again at 1 in a new year', function () {
    expect(($this->allocate)(on: '2027-12-31'))->toBe(1)
        ->and(($this->allocate)(on: '2027-12-31'))->toBe(2)
        ->and(($this->allocate)(on: '2028-01-01'))->toBe(1)
        ->and(($this->allocate)(on: '2027-06-01'))->toBe(3);
});

it('gives the number back when the caller rolls back', function () {
    DB::beginTransaction();
    app(AllocateDocumentNumber::class)->handle('invoice', CarbonImmutable::parse('2027-03-01'));
    DB::rollBack();

    expect(($this->allocate)())->toBe(1);
});

it('refuses to run outside a transaction', function () {
    expect(DB::transactionLevel())->toBe(0)
        ->and(fn () => app(AllocateDocumentNumber::class)->handle('invoice', CarbonImmutable::parse('2027-03-01')))
        ->toThrow(LogicException::class)
        ->and(DB::table('document_sequences')->count())->toBe(0);
});

it('refuses to allocate without a branch', function () {
    app(CurrentBranch::class)->clear();

    expect(fn () => ($this->allocate)())->toThrow(MissingBranchContext::class);
});

it('never hands out the same number twice under concurrency', function (bool $rowExists) {
    $original = DB::getDefaultConnection();

    foreach (['first', 'second'] as $name) {
        config(["database.connections.{$name}" => config('database.connections.tenant')]);
        DB::connection($name)->statement('set session innodb_lock_wait_timeout = 1');
    }

    $allocateOn = function (string $name): int {
        DB::setDefaultConnection($name);

        return app(AllocateDocumentNumber::class)->handle('invoice', CarbonImmutable::parse('2027-03-01'));
    };

    try {
        $before = $rowExists ? ($this->allocate)() : 0;

        DB::connection('second')->beginTransaction();
        // Fixes the snapshot of the second transaction before the first one commits.
        DB::connection('second')->table('document_sequences')->count();
        DB::connection('first')->beginTransaction();

        $first = $allocateOn('first');

        // The first transaction is still open, so the second one has to wait (here: until it gives up).
        expect(fn () => $allocateOn('second'))->toThrow(QueryException::class, 'Lock wait timeout');

        DB::connection('first')->commit();
        $second = $allocateOn('second');
        DB::connection('second')->commit();

        expect([$first, $second])->toBe([$before + 1, $before + 2]);
    } finally {
        DB::setDefaultConnection($original);

        foreach (['first', 'second'] as $name) {
            DB::connection($name)->rollBack(0);
            DB::purge($name);
        }
    }
})->with(['existing sequence' => true, 'first number of the year' => false])->group('mysql');
