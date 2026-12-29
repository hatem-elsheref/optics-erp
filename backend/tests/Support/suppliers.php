<?php

declare(strict_types=1);

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Suppliers\Actions\PostSupplierEntry;
use App\Modules\Suppliers\Enums\LedgerType;
use App\Modules\Suppliers\Models\Supplier;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;

// Shared by the supplier tests. `test()->branch` is the branch requests are made from.

/** @param  list<string>  $permissions */
function supplierClerk(array $permissions = ['suppliers.view', 'suppliers.manage']): User
{
    $user = User::factory()->create(['role_id' => Role::factory()->create(['permissions' => $permissions])->id]);
    $user->branches()->attach(test()->branch->id);

    return $user;
}

/** @param  array<string, mixed>  $data */
function supplierWrite(string $method, string $path, array $data = []): TestResponse
{
    return test()->withHeader('X-Branch-Id', test()->branch->id)
        ->json($method, test()->tenantUrl('/api/suppliers'.$path), $data);
}

/**
 * Posts ledger entries as later documents will: an amount owed more as a receipt, less as a payment.
 *
 * @param  array<string, string>  $entries  date => signed amount
 */
function postEntries(Supplier $supplier, array $entries): void
{
    foreach ($entries as $on => $amount) {
        DB::transaction(fn () => app(PostSupplierEntry::class)->handle(
            Supplier::lockForPosting($supplier->id),
            str_starts_with($amount, '-') ? LedgerType::Payment : LedgerType::Receipt,
            $amount,
            CarbonImmutable::parse($on),
            null,
            'test',
            str_repeat('1', 26),
        ));
    }
}

/** The maintained balance of every supplier equals the sum of its ledger (SQL sums decimals exactly), and the last balance_after. */
function expectLedgerConsistent(): void
{
    $sums = DB::table('supplier_ledger')->groupBy('supplier_id')->selectRaw('supplier_id, sum(amount) as total')
        ->pluck('total', 'supplier_id');

    foreach (DB::table('suppliers')->get(['id', 'balance']) as $supplier) {
        $last = DB::table('supplier_ledger')->where('supplier_id', $supplier->id)
            ->orderByDesc('created_at')->orderByDesc('id')->value('balance_after');
        expect([$supplier->id => $supplier->balance])->toBe([$supplier->id => (string) ($sums[$supplier->id] ?? '0.00')])
            ->and($last ?? '0.00')->toBe($supplier->balance);
    }
}

/** @param  list<string>  $permissions */
function receiptClerk(array $permissions = ['suppliers.view', 'purchases.manage', 'products.view']): User
{
    return supplierClerk($permissions);
}

/** A clerk of `$branch`, which becomes the test's branch (for tests on real transactions). */
function receiptClerkIn(Branch $branch): User
{
    test()->branch = $branch;

    return receiptClerk();
}

/** @param  array<string, mixed>  $data */
function receiptWrite(string $method, string $path = '', array $data = []): TestResponse
{
    return test()->withHeader('X-Branch-Id', test()->branch->id)
        ->json($method, test()->tenantUrl('/api/receipts'.$path), $data);
}

function receiptGet(string $path = ''): TestResponse
{
    return test()->withHeader('X-Branch-Id', test()->branch->id)->getJson(test()->tenantUrl('/api/receipts'.$path));
}

/**
 * A receipt's body: lines as [variant, quantity, unit cost].
 *
 * @param  list<array{0: ProductVariant, 1: int, 2: string}>  $lines
 * @param  array<string, mixed>  $extra
 * @return array<string, mixed>
 */
function receiptBody(Supplier $supplier, array $lines, array $extra = []): array
{
    return [
        'supplier_id' => $supplier->id,
        'received_on' => now('Africa/Cairo')->toDateString(),
        'lines' => array_map(fn (array $line): array => [
            'variant_id' => $line[0]->id, 'quantity' => $line[1], 'unit_cost' => $line[2],
        ], $lines),
        ...$extra,
    ];
}

/**
 * Saves a draft and returns its id.
 *
 * @param  list<array{0: ProductVariant, 1: int, 2: string}>  $lines
 * @param  array<string, mixed>  $extra
 */
function draftReceipt(Supplier $supplier, array $lines, array $extra = []): string
{
    return receiptWrite('POST', '', receiptBody($supplier, $lines, $extra))->assertCreated()->json('data.id');
}

/** A payment row and its `payment` entry written directly, with no allocation (as an advance before any receipt). */
function unallocatedPayment(Supplier $supplier, string $amount, string $paidOn = '2027-01-01'): string
{
    $id = strtolower((string) Str::ulid());

    DB::transaction(function () use ($supplier, $amount, $paidOn, $id): void {
        DB::table('supplier_payments')->insert([
            'id' => $id,
            'branch_id' => test()->branch->id,
            'number' => 'SP-TEST-'.substr($id, -8),
            'supplier_id' => $supplier->id,
            'amount' => $amount,
            'method' => 'cash',
            'paid_on' => $paidOn,
            'status' => 'posted',
            'user_id' => null,
            'created_at' => now(),
        ]);
        app(PostSupplierEntry::class)->handle(
            Supplier::lockForPosting($supplier->id),
            LedgerType::Payment,
            '-'.$amount,
            CarbonImmutable::parse($paidOn),
            test()->branch->id,
            'supplier_payment',
            $id,
        );
    });

    return $id;
}

/**
 * Every receipt's `paid` is the sum of its allocations and `returned` the sum of its linked returns' totals, paid +
 * returned never pass the total, no payment is allocated beyond its amount and a void payment keeps no allocation.
 */
function expectAllocationsConsistent(): void
{
    $allocated = DB::table('supplier_payment_allocations')->groupBy('goods_receipt_id')
        ->selectRaw('goods_receipt_id, sum(amount) as total')->pluck('total', 'goods_receipt_id');
    $returned = DB::table('supplier_returns')->whereNotNull('goods_receipt_id')->groupBy('goods_receipt_id')
        ->selectRaw('goods_receipt_id, sum(total) as total')->pluck('total', 'goods_receipt_id');

    foreach (DB::table('goods_receipts')->get(['id', 'paid', 'returned', 'total']) as $receipt) {
        expect([$receipt->id => $receipt->paid])->toBe([$receipt->id => (string) ($allocated[$receipt->id] ?? '0.00')])
            ->and([$receipt->id => $receipt->returned])->toBe([$receipt->id => (string) ($returned[$receipt->id] ?? '0.00')])
            ->and(bccomp(bcadd($receipt->paid, $receipt->returned, 2), $receipt->total, 2))->toBeLessThanOrEqual(0);
    }

    $voidAllocated = DB::table('supplier_payment_allocations as a')->join('supplier_payments as p', 'p.id', '=', 'a.payment_id')
        ->where('p.status', 'void')->count();
    expect($voidAllocated)->toBe(0);

    $over = DB::table('supplier_payments as p')
        ->leftJoin('supplier_payment_allocations as a', 'a.payment_id', '=', 'p.id')
        ->groupBy('p.id', 'p.amount')->havingRaw('coalesce(sum(a.amount), 0) > p.amount')->get(['p.id'])->count();

    expect($over)->toBe(0);
}

/**
 * What stock movements are worth: Σ unit cost × units (in or out), exactly, 4 places.
 *
 * @param  iterable<object{unit_cost: string, quantity: int}>  $movements
 */
function movementsValue(iterable $movements): string
{
    $sum = '0';

    foreach ($movements as $movement) {
        $sum = bcadd($sum, bcmul($movement->unit_cost, (string) abs($movement->quantity), 4), 4);
    }

    return $sum;
}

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

/**
 * Saves and posts a receipt; returns its id.
 *
 * @param  list<array{0: ProductVariant, 1: int, 2: string}>  $lines
 * @param  array<string, mixed>  $extra
 */
function postedReceipt(Supplier $supplier, array $lines, array $extra = []): string
{
    $id = draftReceipt($supplier, $lines, $extra);
    receiptWrite('POST', "/{$id}/post")->assertOk();

    return $id;
}

/** |a − b| ≤ tolerance, in exact decimals (no floats). */
function withinOf(string $a, string $b, string $tolerance): bool
{
    $difference = bcsub($a, $b, 4);

    return bccomp(ltrim($difference, '-'), $tolerance, 4) <= 0;
}

/** @param  array<string, mixed>  $data */
function paymentWrite(string $method, string $path = '', array $data = []): TestResponse
{
    return test()->withHeader('X-Branch-Id', test()->branch->id)
        ->json($method, test()->tenantUrl('/api/supplier-payments'.$path), $data);
}

/**
 * A payment's body, paid today in cash unless `$extra` says otherwise.
 *
 * @param  array<string, mixed>  $extra
 * @return array<string, mixed>
 */
function paymentBody(Supplier $supplier, string $amount, array $extra = []): array
{
    return ['supplier_id' => $supplier->id, 'amount' => $amount, 'method' => 'cash',
        'paid_on' => now('Africa/Cairo')->toDateString(), ...$extra];
}

/** @param  array<string, mixed>  $data */
function returnWrite(array $data): TestResponse
{
    return test()->withHeader('X-Branch-Id', test()->branch->id)
        ->postJson(test()->tenantUrl('/api/supplier-returns'), $data);
}

/**
 * A return's body: lines as [variant, quantity] or [variant, quantity, unit cost].
 *
 * @param  list<array{0: ProductVariant, 1: int, 2?: string}>  $lines
 * @param  array<string, mixed>  $extra
 * @return array<string, mixed>
 */
function returnBody(Supplier $supplier, array $lines, array $extra = []): array
{
    return [
        'supplier_id' => $supplier->id,
        'returned_on' => now('Africa/Cairo')->toDateString(),
        'reason' => 'تالف من المصنع',
        'lines' => array_map(fn (array $line): array => [
            'variant_id' => $line[0]->id, 'quantity' => $line[1], ...(isset($line[2]) ? ['unit_cost' => $line[2]] : []),
        ], $lines),
        ...$extra,
    ];
}
