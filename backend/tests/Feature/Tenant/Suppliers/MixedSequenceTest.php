<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Suppliers\Models\Supplier;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

/*
 * ~200 random steps over receipts, returns, payments and transfers in two branches with two suppliers (a fixed seed, so a
 * failure replays). Refusals (422) are part of the game and skipped; after every step the ledgers, allocations and stock
 * must still add up, and a transfer step must not change how much stock exists (on shelves + on the way).
 */

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branches = [
        Branch::factory()->create(['code' => 'MAADI']),
        Branch::factory()->create(['code' => 'WH', 'kind' => 'warehouse']),
    ];
    $this->actingAs(stockClerk([
        'suppliers.view', 'suppliers.manage', 'purchases.manage', 'products.view', 'costs.view',
        'supplier_payments.create', 'stock.transfer',
    ], $this->branches), 'sanctum');
    $this->suppliers = Supplier::factory()->count(2)->create()->all();
    $this->variants = [shelfVariant('V-1'), shelfVariant('V-2'), shelfVariant('V-3')];
    // Written through `test()`, which hands out a proxy: arrays live on an object.
    $this->seen = (object) ['receipts' => [], 'payments' => [], 'transfers' => []];
    mt_srand(20270310);
});

/**
 * @template T
 *
 * @param  list<T>  $items
 * @return T|null
 */
function anyOf(array $items): mixed
{
    return $items === [] ? null : $items[mt_rand(0, count($items) - 1)];
}

/** A cost with 2 or 4 places between 0.50 and 60. */
function anyCost(): string
{
    return bcdiv((string) mt_rand(50, 6000), '100', 2).(mt_rand(0, 3) === 0 ? (string) mt_rand(10, 99) : '');
}

/** Under `$branch`'s header from now on (the helpers send `test()->branch`). */
function inBranch(Branch $branch): void
{
    test()->branch = $branch;
}

/** On shelves in every branch plus on the way between them. */
function stockThatExists(): int
{
    return (int) DB::table('stock_levels')->sum('quantity') + (int) DB::table('stock_transfer_lines as l')
        ->join('stock_transfers as t', 't.id', '=', 'l.stock_transfer_id')->where('t.status', 'sent')->sum('l.quantity');
}

/** Each level holds what its last movement left, at a cost never below zero. */
function expectLevelsMatchTheirLastMovement(): void
{
    foreach (DB::table('stock_levels')->get() as $level) {
        $last = DB::table('stock_movements')->where(['branch_id' => $level->branch_id, 'variant_id' => $level->variant_id])
            ->orderByDesc('occurred_at')->orderByDesc('id')->first();

        if ($last !== null) {
            expect([$level->quantity, $level->avg_cost])->toBe([$last->quantity_after, $last->avg_cost_after]);
        }

        expect($level->quantity)->toBeGreaterThanOrEqual(0)->and(bccomp($level->avg_cost, '0', 4))->toBeGreaterThanOrEqual(0);
    }
}

/** @return array{string, TestResponse} */
function randomStep(): array
{
    $t = test();
    $roll = mt_rand(1, 100);

    if ($roll <= 24) {
        inBranch(anyOf($t->branches));
        $supplier = anyOf($t->suppliers);
        $lines = array_map(fn (ProductVariant $v): array => [$v, mt_rand(1, 6), anyCost()],
            array_slice($t->variants, mt_rand(0, 2), mt_rand(1, 2)));
        $draft = receiptWrite('POST', '', receiptBody($supplier, $lines))->assertCreated()->json('data.id');
        $response = receiptWrite('POST', "/{$draft}/post");
        $t->seen->receipts[] = ['id' => $draft, 'branch' => $t->branch, 'supplier' => $supplier, 'variants' => array_column($lines, 0)];

        return ['receipt', $response];
    }

    if ($roll <= 29 && ($receipt = anyOf($t->seen->receipts)) !== null) {
        inBranch($receipt['branch']);

        return ['receipt void', receiptWrite('POST', "/{$receipt['id']}/void", ['reason' => 'خطأ'])];
    }

    if ($roll <= 39 && ($receipt = anyOf($t->seen->receipts)) !== null) {
        inBranch($receipt['branch']);
        $body = returnBody($receipt['supplier'], [[anyOf($receipt['variants']), mt_rand(1, 3)]], ['goods_receipt_id' => $receipt['id']]);

        return ['linked return', returnWrite($body)];
    }

    if ($roll <= 47) {
        inBranch(anyOf($t->branches));
        $line = mt_rand(0, 1) === 0 ? [anyOf($t->variants), mt_rand(1, 2)] : [anyOf($t->variants), mt_rand(1, 2), anyCost()];

        return ['unlinked return', returnWrite(returnBody(anyOf($t->suppliers), [$line]))];
    }

    if ($roll <= 67) {
        inBranch(anyOf($t->branches));
        $supplier = anyOf($t->suppliers);
        $open = DB::table('goods_receipts')->where(['supplier_id' => $supplier->id, 'status' => 'posted'])
            ->whereRaw('paid + returned < total')->get(['id', 'total', 'paid', 'returned'])->all();
        $picked = $roll <= 55 ? anyOf($open) : null;
        $extra = $picked === null ? [] : ['allocations' => [['receipt_id' => $picked->id,
            'amount' => bcsub(bcsub($picked->total, $picked->paid, 2), $picked->returned, 2)]]];
        $amount = $picked === null ? bcdiv((string) mt_rand(100, 20000), '100', 2) : $extra['allocations'][0]['amount'];
        $response = paymentWrite('POST', '', paymentBody($supplier, $amount, $extra));
        $t->seen->payments[] = ['id' => $response->json('data.id'), 'branch' => $t->branch];

        return [$picked === null ? 'payment' : 'picked payment', $response];
    }

    if ($roll <= 72 && ($payment = anyOf($t->seen->payments)) !== null && $payment['id'] !== null) {
        inBranch($payment['branch']);

        return ['payment void', paymentWrite('POST', "/{$payment['id']}/void", ['reason' => 'شيك مرتد'])];
    }

    return transferStep($roll);
}

/** @return array{string, TestResponse} */
function transferStep(int $roll): array
{
    $t = test();
    $sent = array_values(array_filter($t->seen->transfers, fn (array $tr): bool => $tr['open']));

    if ($roll <= 86 || $sent === []) {
        [$from, $to] = mt_rand(0, 1) === 0 ? $t->branches : array_reverse($t->branches);
        $response = transferWrite('', transferBody([[anyOf($t->variants), mt_rand(1, 3)]], $to), $from);

        if ($response->status() === 201) {
            $t->seen->transfers[] = ['id' => $response->json('data.id'), 'from' => $from, 'to' => $to, 'open' => true];
        }

        return ['transfer send', $response];
    }

    $transfer = anyOf($sent);
    $receive = $roll <= 94;
    $response = $receive
        ? transferWrite("/{$transfer['id']}/receive", from: $transfer['to'])
        : transferWrite("/{$transfer['id']}/cancel", from: $transfer['from']);

    foreach ($t->seen->transfers as $i => $tr) {
        if ($tr['id'] === $transfer['id'] && $response->status() === 200) {
            $t->seen->transfers[$i]['open'] = false;
        }
    }

    return [$receive ? 'transfer receive' : 'transfer cancel', $response];
}

it('keeps every ledger, allocation and level adding up through a long mixed sequence', function () {
    $done = [];

    for ($step = 1; $step <= 200; $step++) {
        $this->travel(1)->seconds();
        $before = stockThatExists();
        [$kind, $response] = randomStep();

        expect($response->status())->toBeIn([200, 201, 422], "step {$step} ({$kind}): ".$response->getContent());
        $outcome = $response->status() === 422 ? 'refused' : 'done';
        $done[$kind][$outcome] = ($done[$kind][$outcome] ?? 0) + 1;

        expectLedgerConsistent();
        expectAllocationsConsistent();
        expectStockConsistent();
        expectLevelsMatchTheirLastMovement();

        if (str_starts_with($kind, 'transfer')) {
            expect(stockThatExists())->toBe($before, "step {$step} ({$kind})");
        }
    }

    // The sequence really did each thing, not only refuse it.
    foreach (['receipt', 'receipt void', 'linked return', 'unlinked return', 'picked payment', 'payment', 'payment void',
        'transfer send', 'transfer receive', 'transfer cancel'] as $kind) {
        expect($done[$kind]['done'] ?? 0)->toBeGreaterThan(0, "{$kind} never went through: ".json_encode($done));
    }
})->group('integrity');
