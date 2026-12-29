<?php

declare(strict_types=1);

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\WithoutTenantTransaction;

/*
 * Timings of the receipts list on a large shop: 2 branches, 200 suppliers, 30,000 receipts (a tenth drafts) with
 * 90,000 lines. Run by hand: `vendor/bin/pest tests/Perf --group=perf`. Prints each read's median of five. Committed
 * rows, removed after.
 */
uses(WithoutTenantTransaction::class);

afterEach(function () {
    DB::table('goods_receipt_lines')->delete();
    DB::table('goods_receipts')->delete();
    DB::table('suppliers')->delete();
    DB::table('product_variants')->where('sku', 'like', 'V-PERF-R%')->delete();
    DB::table('products')->where('code', 'like', 'P-V-PERF-R%')->delete();
    $users = DB::table('users')->whereIn('id', DB::table('branch_user')->join('branches', 'branches.id', '=', 'branch_user.branch_id')
        ->whereIn('branches.code', ['RCA', 'RCB'])->select('branch_user.user_id'))->get(['id', 'role_id']);
    DB::table('branch_user')->whereIn('user_id', $users->pluck('id'))->delete();
    DB::table('users')->whereIn('id', $users->pluck('id'))->delete();
    DB::table('roles')->whereIn('id', $users->pluck('role_id'))->delete();
    DB::table('branches')->whereIn('code', ['RCA', 'RCB'])->delete();
});

it('times the receipts list of a large shop', function () {
    $branches = [Branch::factory()->create(['code' => 'RCA']), Branch::factory()->create(['code' => 'RCB'])];
    $user = User::factory()->create(['role_id' => Role::factory()->create(['permissions' => ['suppliers.view', 'purchases.manage']])->id]);
    $user->branches()->attach([$branches[0]->id, $branches[1]->id]);
    $variants = array_map(fn (int $i) => shelfVariant('V-PERF-R'.$i)->id, range(1, 3));
    $at = now()->toDateTimeString();
    $suppliers = [];

    for ($s = 1; $s <= 200; $s++) {
        $suppliers[] = ['id' => strtolower((string) Str::ulid()), 'code' => sprintf('S-%06d', $s), 'name' => "Supplier {$s}",
            'name_search' => "supplier {$s}", 'balance' => '0', 'created_at' => $at, 'updated_at' => $at];
    }

    DB::table('suppliers')->insert($suppliers);
    $receipts = [];
    $lines = [];

    for ($r = 1; $r <= 30000; $r++) {
        $id = strtolower((string) Str::ulid());
        $branch = $branches[$r % 2];
        $draft = $r % 10 === 0;
        $receipts[] = [
            'id' => $id, 'branch_id' => $branch->id, 'supplier_id' => $suppliers[$r % 200]['id'],
            'number' => $draft ? null : sprintf('GRN-%s-2027-%06d', $branch->code, $r), 'supplier_invoice_no' => "INV-{$r}",
            'received_on' => now()->subDays($r % 700)->toDateString(), 'status' => $draft ? 'draft' : 'posted',
            'subtotal' => '300.00', 'discount' => '0', 'tax' => '0', 'total' => '300.00', 'paid' => (string) (($r % 3) * 150),
            'user_id' => $user->id, 'created_at' => $at, 'updated_at' => $at,
        ];

        foreach ($variants as $variant) {
            $lines[] = ['id' => strtolower((string) Str::ulid()), 'goods_receipt_id' => $id, 'variant_id' => $variant, 'quantity' => 10,
                'unit_cost' => '10', 'line_total' => '100'];
        }
    }

    foreach ([['goods_receipts', $receipts], ['goods_receipt_lines', $lines]] as [$table, $rows]) {
        foreach (array_chunk($rows, 2000) as $chunk) {
            DB::table($table)->insert($chunk);
        }
    }

    DB::statement('analyze table goods_receipts, goods_receipt_lines');
    $this->actingAs($user, 'sanctum');

    $reads = [
        'list' => '',
        'page 50' => '?page=50',
        'all branches' => '?all_branches=1',
        'unpaid, partial' => '?payment_status=unpaid,partial',
        'one supplier' => '?supplier_id='.$suppliers[7]['id'],
        'drafts' => '?status=draft',
        'q=number' => '?q=001234',
        'q=invoice' => '?q=INV-2999',
        'month' => '?from='.now()->subDays(30)->toDateString(),
        'by total' => '?sort=-total',
    ];
    $out = "\n";

    foreach ($reads as $name => $query) {
        $path = '/api/receipts'.$query;
        $request = fn () => $this->withHeader('X-Branch-Id', $branches[0]->id)->getJson($this->tenantUrl($path))->assertOk();
        $request();
        $times = [];

        for ($run = 0; $run < 5; $run++) {
            $start = hrtime(true);
            $request();
            $times[] = (hrtime(true) - $start) / 1e6;
        }

        sort($times);
        $out .= sprintf("%-20s %7.1f ms\n", $name, $times[2]);
    }

    fwrite(STDERR, $out);
})->group('perf');
