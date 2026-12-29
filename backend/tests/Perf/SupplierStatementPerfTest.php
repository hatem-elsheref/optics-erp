<?php

declare(strict_types=1);

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\WithoutTenantTransaction;

/*
 * Timings of the statement, purchase history and last prices on a large shop: 2,000 suppliers, 200,000 ledger entries,
 * 25,000 posted receipts with 100,000 lines, 2,000 variants. The first supplier is a heavy one (20,000 entries, 2,500
 * receipts, 10,000 lines, every variant bought), far past an optical shop's. Run by hand:
 * `vendor/bin/pest tests/Perf --group=perf`. Prints each read's median of five, and the plan of any query over 50 ms.
 * Committed rows, removed after.
 */
uses(WithoutTenantTransaction::class);

afterEach(function () {
    // Only its own rows: its suppliers are named "ST Supplier n", its documents were written in STA and STB.
    $suppliers = DB::table('suppliers')->where('name_search', 'like', 'st supplier %')->pluck('id');
    $receipts = DB::table('goods_receipts')->whereIn('supplier_id', $suppliers)->pluck('id');

    foreach ($suppliers->chunk(1000) as $ids) {
        foreach (['supplier_ledger', 'supplier_variant_prices', 'supplier_returns', 'supplier_payments'] as $table) {
            DB::table($table)->whereIn('supplier_id', $ids)->delete();
        }
    }

    foreach ($receipts->chunk(1000) as $ids) {
        DB::table('goods_receipt_lines')->whereIn('goods_receipt_id', $ids)->delete();
        DB::table('goods_receipts')->whereIn('id', $ids)->delete();
    }

    DB::table('suppliers')->whereIn('id', $suppliers)->delete();

    // Its own catalog only: CatalogStockPerfTest, earlier in the same run, leaves its rows behind.
    DB::table('product_variants')->where('sku', 'like', 'STV-%')->delete();
    DB::table('products')->where('code', 'like', 'ST-%')->delete();

    $users = DB::table('users')->whereIn('id', DB::table('branch_user')->join('branches', 'branches.id', '=', 'branch_user.branch_id')
        ->whereIn('branches.code', ['STA', 'STB'])->select('branch_user.user_id'))->get(['id', 'role_id']);
    DB::table('branch_user')->whereIn('user_id', $users->pluck('id'))->delete();
    DB::table('users')->whereIn('id', $users->pluck('id'))->delete();
    DB::table('roles')->whereIn('id', $users->pluck('role_id'))->delete();
    DB::table('branches')->whereIn('code', ['STA', 'STB'])->delete();
});

/** @param  list<array<string, mixed>>  $rows */
function statementPerfInsert(string $table, array $rows): void
{
    foreach (array_chunk($rows, 2000) as $chunk) {
        DB::table($table)->insert($chunk);
    }
}

it('times the statement, purchase history and prices of a large shop', function () {
    $branches = [Branch::factory()->create(['code' => 'STA']), Branch::factory()->create(['code' => 'STB'])];
    $user = User::factory()->create(['role_id' => Role::factory()->create(['permissions' => ['suppliers.view', 'costs.view']])->id]);
    $user->branches()->attach([$branches[0]->id, $branches[1]->id]);
    $at = now()->toDateTimeString();
    $ulid = fn (): string => strtolower((string) Str::ulid());
    $day = fn (int $n): string => now()->subDays($n % 700)->toDateString();
    [$products, $variants, $suppliers] = [[], [], []];

    for ($p = 0; $p < 400; $p++) {
        $id = $ulid();
        $products[] = ['id' => $id, 'code' => sprintf('ST-%06d', $p + 1), 'kind' => 'frame', 'name' => "Frame {$p}",
            'name_search' => "frame {$p}", 'price' => '500', 'created_at' => $at, 'updated_at' => $at];

        for ($v = 0; $v < 5; $v++) {
            $variants[] = ['id' => $ulid(), 'product_id' => $id, 'sku' => sprintf('STV-%05d', count($variants) + 1),
                'signature' => "s{$v}", 'color_code' => "C{$v}", 'created_at' => $at, 'updated_at' => $at];
        }
    }

    for ($s = 0; $s < 2000; $s++) {
        $suppliers[] = ['id' => $ulid(), 'code' => sprintf('ST-S-%06d', $s + 1), 'name' => "ST Supplier {$s}",
            'name_search' => "st supplier {$s}", 'balance' => $s === 0 ? '20000.00' : '90.00', 'created_at' => $at, 'updated_at' => $at];
    }

    statementPerfInsert('products', $products);
    statementPerfInsert('product_variants', $variants);
    statementPerfInsert('suppliers', $suppliers);

    // Receipt r is the heavy supplier's for r < 2,500, the others' in turn after.
    $of = fn (int $r): int => $r < 2500 ? 0 : 1 + $r % 1999;
    [$receipts, $lines, $payments, $documents] = [[], [], [], []];

    for ($r = 0; $r < 25000; $r++) {
        $s = $of($r);
        $branch = $branches[$r % 2];
        $receipt = $ulid();
        $payment = $ulid();
        $receipts[] = ['id' => $receipt, 'branch_id' => $branch->id, 'supplier_id' => $suppliers[$s]['id'],
            'number' => sprintf('GRN-%s-2027-%06d', $branch->code, $r), 'received_on' => $day($r), 'status' => 'posted',
            'subtotal' => '400.00', 'discount' => '0', 'tax' => '0', 'total' => '400.00', 'user_id' => $user->id,
            'posted_at' => $at, 'created_at' => $at, 'updated_at' => $at];
        $payments[] = ['id' => $payment, 'branch_id' => $branch->id, 'number' => sprintf('SP-%s-2027-%06d', $branch->code, $r),
            'supplier_id' => $suppliers[$s]['id'], 'amount' => '100.00', 'method' => 'cash', 'paid_on' => $day($r),
            'status' => 'posted', 'user_id' => $user->id, 'created_at' => $at];
        $documents[$s][] = ['goods_receipt', 'receipt', $receipt, $branch->id];
        $documents[$s][] = ['supplier_payment', 'payment', $payment, $branch->id];

        for ($l = 0; $l < 4; $l++) {
            $lines[] = ['id' => $ulid(), 'goods_receipt_id' => $receipt, 'variant_id' => $variants[($r * 4 + $l) % 2000]['id'],
                'quantity' => 1, 'unit_cost' => '100', 'line_total' => '100', 'net_unit_cost' => '100'];
        }
    }

    statementPerfInsert('goods_receipts', $receipts);
    statementPerfInsert('goods_receipt_lines', $lines);
    statementPerfInsert('supplier_payments', $payments);
    unset($receipts, $lines, $payments);

    $ledger = [];

    for ($n = 0; $n < 200000; $n++) {
        $s = $n < 20000 ? 0 : 1 + $n % 1999;
        [$source, $type, $id, $branch] = $documents[$s][$n % count($documents[$s])];
        $ledger[] = ['id' => $ulid(), 'supplier_id' => $suppliers[$s]['id'], 'type' => $type,
            'amount' => $type === 'receipt' ? '2.00' : '-1.00', 'balance_after' => '0', 'branch_id' => $branch,
            'source_type' => $source, 'source_id' => $id, 'occurred_on' => $day($n), 'created_at' => $at];

        if (count($ledger) === 10000) {
            statementPerfInsert('supplier_ledger', $ledger);
            $ledger = [];
        }
    }

    $prices = [];

    foreach ($suppliers as $s => $supplier) {
        for ($v = 0, $count = $s === 0 ? 2000 : 20; $v < $count; $v++) {
            $prices[] = ['supplier_id' => $supplier['id'], 'variant_id' => $variants[($s * 20 + $v) % 2000]['id'],
                'last_unit_cost' => '100', 'last_received_on' => $day($v), 'updated_at' => $at];
        }
    }

    statementPerfInsert('supplier_variant_prices', $prices);
    DB::statement('analyze table suppliers, supplier_ledger, goods_receipts, goods_receipt_lines, supplier_payments, '
        .'supplier_variant_prices, products, product_variants');
    $this->actingAs($user, 'sanctum');

    $heavy = '/api/suppliers/'.$suppliers[0]['id'];
    $typical = '/api/suppliers/'.$suppliers[1234]['id'];
    $reads = [
        'statement typical' => "{$typical}/statement",
        'statement heavy' => "{$heavy}/statement",
        'statement heavy last page' => "{$heavy}/statement?page=200&per_page=100",
        'statement heavy from' => "{$heavy}/statement?from=".$day(90),
        'purchases month typical' => "{$typical}/purchases",
        'purchases item typical' => "{$typical}/purchases?group=item",
        'purchases month heavy' => "{$heavy}/purchases",
        'purchases item heavy' => "{$heavy}/purchases?group=item",
        'prices typical' => "{$typical}/prices",
        'prices heavy' => "{$heavy}/prices",
        'prices heavy page 50' => "{$heavy}/prices?page=50",
        'prices heavy q=name' => "{$heavy}/prices?q=Frame%2012",
        'export typical (file)' => "{$typical}/statement/export",
        'export heavy (10k rows)' => "{$heavy}/statement/export",
    ];
    $out = "\n";
    $slow = [];

    foreach ($reads as $name => $path) {
        $request = function () use ($path): void {
            $response = $this->getJson($this->tenantUrl($path))->assertOk();

            if (str_contains($path, '/export')) {
                $response->streamedContent();
            }
        };
        $request();
        $times = [];

        for ($run = 0; $run < 5; $run++) {
            $start = hrtime(true);
            $request();
            $times[] = (hrtime(true) - $start) / 1e6;
        }

        sort($times);
        $out .= sprintf("%-26s %7.1f ms\n", $name, $times[2]);
        DB::connection('tenant')->flushQueryLog();
        DB::connection('tenant')->enableQueryLog();
        $request();
        DB::connection('tenant')->disableQueryLog();

        foreach (DB::connection('tenant')->getQueryLog() as $query) {
            if ($query['time'] > 50 && ! isset($slow[$query['query']])) {
                $slow[$query['query']] = [$name, $query['time'], $query['bindings']];
            }
        }
    }

    foreach ($slow as $sql => [$name, $time, $bindings]) {
        $plan = DB::connection('tenant')->select('explain analyze '.$sql, $bindings);
        $out .= sprintf("\n-- %s (%.0f ms): %s\n%s", $name, $time, Str::limit($sql, 200), Str::limit(current((array) $plan[0]), 2500));
    }

    fwrite(STDERR, $out);
})->group('perf');
