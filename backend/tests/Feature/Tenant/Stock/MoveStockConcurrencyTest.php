<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Catalog\Models\Product;
use App\Modules\Stock\Actions\MoveStock;
use App\Modules\Stock\Actions\UpdateStockLevel;
use App\Modules\Stock\Data\LevelData;
use App\Modules\Stock\Data\Move;
use App\Modules\Stock\Enums\MovementType;
use App\Modules\Stock\StockInsufficient;
use App\Shared\Branching\CurrentBranch;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Tests\Support\WithoutTenantTransaction;

// Real transactions and a second connection: no wrapping transaction, so the rows written here are deleted by hand.
uses(WithoutTenantTransaction::class);

beforeEach(function () {
    $this->branch = Branch::create(['code' => 'STK-MAADI', 'name' => 'Maadi']);
    app(CurrentBranch::class)->set($this->branch);
    $this->product = Product::query()->create(['kind' => 'frame', 'code' => 'P-STK', 'name' => 'Stock', 'price' => '1']);
    $this->variant = $this->product->variants()->create(['sku' => 'V-STK', 'signature' => 'stk']);
    $this->move = fn (MovementType $type) => app(MoveStock::class)->handle($this->branch->id, [
        new Move($this->variant->id, $type, 1, $type->isInbound() ? '10.0000' : null, 'test', str_repeat('1', 26)),
    ]);
});

afterEach(function () {
    expectStockConsistent();

    DB::table('audit_events')->where('subject_id', $this->variant->id)->delete();
    DB::table('stock_movements')->where('branch_id', $this->branch->id)->delete();
    DB::table('stock_levels')->where('branch_id', $this->branch->id)->delete();
    DB::table('product_variants')->where('product_id', $this->product->id)->delete();
    Product::query()->whereKey($this->product->id)->delete();
    Branch::whereKey($this->branch->id)->delete();
});

it('refuses to move stock outside a transaction', function () {
    expect(fn () => ($this->move)(MovementType::Receipt))->toThrow(LogicException::class, 'inside a transaction')
        ->and(DB::table('stock_levels')->count())->toBe(0)
        ->and(DB::table('stock_movements')->count())->toBe(0);
});

/** Two connections to the tenant database that give up on a lock after a second. */
function twoConnections(Closure $test): void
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

function on(string $connection, Closure $work): mixed
{
    DB::setDefaultConnection($connection);

    return $work();
}

it('makes a second taker of the last one wait, then refuses them', function () {
    twoConnections(function (): void {
        for ($round = 0; $round < 6; $round++) {
            [$winner, $loser] = $round % 2 === 0 ? ['first', 'second'] : ['second', 'first'];
            on($winner, fn () => DB::transaction(fn () => ($this->move)(MovementType::Receipt)));

            DB::connection($winner)->beginTransaction();
            DB::connection($loser)->beginTransaction();
            // The loser's snapshot is from while the one was still there: only a locking read can tell it otherwise.
            expect((int) DB::connection($loser)->table('stock_levels')->value('quantity'))->toBe(1);
            on($winner, fn () => ($this->move)(MovementType::Damaged));

            expect(fn () => on($loser, fn () => ($this->move)(MovementType::Damaged)))
                ->toThrow(QueryException::class, 'Lock wait timeout');

            DB::connection($winner)->commit();

            expect(fn () => on($loser, fn () => ($this->move)(MovementType::Damaged)))->toThrow(StockInsufficient::class);
            DB::connection($loser)->rollBack(0);
        }

        expect((int) DB::table('stock_levels')->value('quantity'))->toBe(0)
            ->and(DB::table('stock_movements')->where('type', 'damaged')->count())->toBe(6)
            ->and((int) DB::table('stock_movements')->sum('quantity'))->toBe(0)
            ->and((int) DB::table('stock_movements')->min('quantity_after'))->toBe(0);
    });
})->group('mysql');

it('serialises the first movements of a variant', function () {
    twoConnections(function (): void {
        DB::connection('first')->beginTransaction();
        DB::connection('second')->beginTransaction();
        on('first', fn () => ($this->move)(MovementType::Receipt));

        expect(fn () => on('second', fn () => ($this->move)(MovementType::Receipt)))
            ->toThrow(QueryException::class, 'Lock wait timeout');

        DB::connection('first')->commit();
        on('second', fn () => ($this->move)(MovementType::Receipt));
        DB::connection('second')->commit();

        expect((int) DB::table('stock_levels')->value('quantity'))->toBe(2)
            ->and(DB::table('stock_movements')->orderBy('quantity_after')->pluck('quantity_after')->all())->toBe([1, 2]);
    });
})->group('mysql');

it('keeps a first receipt and a shelf set at the same time, whichever takes the level first', function (bool $shelfFirst) {
    $shelve = fn () => app(UpdateStockLevel::class)->handle(
        $this->branch->id,
        $this->variant->id,
        new LevelData('درج 3', null, ['location']),
    );
    $receive = fn () => DB::transaction(fn () => ($this->move)(MovementType::Receipt));

    twoConnections(function () use ($shelfFirst, $shelve, $receive): void {
        [$holder, $waiter] = $shelfFirst ? [$shelve, $receive] : [$receive, $shelve];

        DB::connection('first')->beginTransaction();
        on('first', $holder);

        // Held until the first commits: the second neither overtakes it nor writes over it.
        expect(fn () => on('second', $waiter))->toThrow(QueryException::class, 'Lock wait timeout');

        DB::connection('first')->commit();
        on('second', $waiter);

        $level = DB::table('stock_levels')->where('variant_id', $this->variant->id)->sole();
        expect([(int) $level->quantity, $level->avg_cost, $level->location])->toBe([1, '10.0000', 'درج 3']);
    });
})->with(['receipt first' => false, 'shelf first' => true])->group('mysql');
