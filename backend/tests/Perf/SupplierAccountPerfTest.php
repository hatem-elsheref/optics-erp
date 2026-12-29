<?php

declare(strict_types=1);

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\WithoutTenantTransaction;

/*
 * Timings of payments, returns and outstanding receipts on a large shop: 2 branches, 200 suppliers, 30,000 posted
 * receipts, 30,000 payments (each allocated to one receipt), 10,000 returns. Run by hand:
 * `vendor/bin/pest tests/Perf --group=perf`. Prints each read's median of five. Committed rows, removed after.
 */
uses(WithoutTenantTransaction::class);

afterEach(function () {
    foreach (['supplier_payment_allocations', 'supplier_payments', 'supplier_returns', 'goods_receipts', 'suppliers'] as $table) {
        DB::table($table)->delete();
    }

    $users = DB::table('users')->whereIn('id', DB::table('branch_user')->join('branches', 'branches.id', '=', 'branch_user.branch_id')
        ->whereIn('branches.code', ['SAA', 'SAB'])->select('branch_user.user_id'))->get(['id', 'role_id']);
    DB::table('branch_user')->whereIn('user_id', $users->pluck('id'))->delete();
    DB::table('users')->whereIn('id', $users->pluck('id'))->delete();
    DB::table('roles')->whereIn('id', $users->pluck('role_id'))->delete();
    DB::table('branches')->whereIn('code', ['SAA', 'SAB'])->delete();
});

/** @param  list<array<string, mixed>>  $rows */
function insertChunked(string $table, array $rows): void
{
    foreach (array_chunk($rows, 2000) as $chunk) {
        DB::table($table)->insert($chunk);
    }
}

it('times the supplier account reads of a large shop', function () {
    $branches = [Branch::factory()->create(['code' => 'SAA']), Branch::factory()->create(['code' => 'SAB'])];
    $user = User::factory()->create(['role_id' => Role::factory()->create(['permissions' => ['suppliers.view']])->id]);
    $user->branches()->attach([$branches[0]->id, $branches[1]->id]);
    $at = now()->toDateTimeString();
    $ulid = fn (): string => strtolower((string) Str::ulid());
    $suppliers = [];

    for ($s = 1; $s <= 200; $s++) {
        $suppliers[] = ['id' => $ulid(), 'code' => sprintf('S-%06d', $s), 'name' => "Supplier {$s}",
            'name_search' => "supplier {$s}", 'balance' => '0', 'created_at' => $at, 'updated_at' => $at];
    }

    insertChunked('suppliers', $suppliers);
    [$receipts, $payments, $allocations, $returns] = [[], [], [], []];

    for ($r = 1; $r <= 30000; $r++) {
        $branch = $branches[$r % 2];
        $supplier = $suppliers[$r % 200]['id'];
        $on = now()->subDays($r % 700)->toDateString();
        $receipt = $ulid();
        $receipts[] = ['id' => $receipt, 'branch_id' => $branch->id, 'supplier_id' => $supplier,
            'number' => sprintf('GRN-%s-2027-%06d', $branch->code, $r), 'received_on' => $on, 'status' => 'posted',
            'subtotal' => '300.00', 'discount' => '0', 'tax' => '0', 'total' => '300.00', 'paid' => (string) (($r % 3) * 100),
            'returned' => $r % 3 === 0 ? '0' : '50.00', 'user_id' => $user->id, 'created_at' => $at, 'updated_at' => $at];
        $payment = $ulid();
        $payments[] = ['id' => $payment, 'branch_id' => $branch->id, 'number' => sprintf('SP-%s-2027-%06d', $branch->code, $r),
            'supplier_id' => $supplier, 'amount' => '200.00', 'method' => 'cash', 'reference' => "REF-{$r}", 'paid_on' => $on,
            'status' => 'posted', 'user_id' => $user->id, 'created_at' => $at];
        $allocations[] = ['id' => $ulid(), 'payment_id' => $payment, 'goods_receipt_id' => $receipt,
            'amount' => (string) (($r % 3) * 100), 'created_at' => $at];

        if ($r % 3 !== 0) {
            $returns[] = ['id' => $ulid(), 'branch_id' => $branch->id, 'number' => sprintf('SR-%s-2027-%06d', $branch->code, $r),
                'supplier_id' => $supplier, 'goods_receipt_id' => $r % 2 === 0 ? $receipt : null, 'returned_on' => $on,
                'reason' => 'x', 'value' => '50.0000', 'total' => '50.00', 'user_id' => $user->id, 'created_at' => $at];
        }
    }

    insertChunked('goods_receipts', $receipts);
    insertChunked('supplier_payments', $payments);
    insertChunked('supplier_payment_allocations', $allocations);
    insertChunked('supplier_returns', array_slice($returns, 0, 10000));
    DB::statement('analyze table goods_receipts, supplier_payments, supplier_payment_allocations, supplier_returns');
    $this->actingAs($user, 'sanctum');
    $supplier = $suppliers[7]['id'];

    $reads = [
        'payments' => '/api/supplier-payments',
        'payments page 50' => '/api/supplier-payments?page=50',
        'payments supplier' => '/api/supplier-payments?supplier_id='.$supplier,
        'payments q=REF' => '/api/supplier-payments?q=REF-2999',
        'returns' => '/api/supplier-returns',
        'returns supplier' => '/api/supplier-returns?supplier_id='.$supplier,
        'outstanding' => "/api/suppliers/{$supplier}/outstanding",
        'receipts unpaid,partial' => '/api/receipts?payment_status=unpaid,partial&all_branches=1',
    ];
    $out = "\n";

    foreach ($reads as $name => $path) {
        $request = fn () => $this->withHeader('X-Branch-Id', $branches[0]->id)->getJson($this->tenantUrl($path))->assertOk();
        $request();
        $times = [];

        for ($run = 0; $run < 5; $run++) {
            $start = hrtime(true);
            $request();
            $times[] = (hrtime(true) - $start) / 1e6;
        }

        sort($times);
        $out .= sprintf("%-24s %7.1f ms\n", $name, $times[2]);
    }

    fwrite(STDERR, $out);
})->group('perf');
