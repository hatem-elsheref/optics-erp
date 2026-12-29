<?php

declare(strict_types=1);

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\WithoutTenantTransaction;

/*
 * Timings of the transfer reads on a large shop: five branches, 2,000 variants held in each, 30,000 transfers with
 * 120,000 lines between them (one in ten still on the way). Run by hand: `vendor/bin/pest tests/Perf --group=perf`.
 * Prints each read's median of five, and the plan of any query over 50 ms. Committed rows, removed after.
 */
uses(WithoutTenantTransaction::class);

const TRANSFER_PERF_CODES = ['TFA', 'TFB', 'TFC', 'TFD', 'TFE'];

afterEach(function () {
    $branches = DB::table('branches')->whereIn('code', TRANSFER_PERF_CODES)->pluck('id');
    $transfers = DB::table('stock_transfers')->whereIn('from_branch_id', $branches)->pluck('id');

    foreach ($transfers->chunk(2000) as $ids) {
        DB::table('stock_transfer_lines')->whereIn('stock_transfer_id', $ids)->delete();
        DB::table('stock_transfers')->whereIn('id', $ids)->delete();
    }

    DB::table('stock_levels')->whereIn('branch_id', $branches)->delete();
    DB::table('product_variants')->where('sku', 'like', 'TFV-%')->delete();
    DB::table('products')->where('code', 'like', 'TF-%')->delete();

    $users = DB::table('branch_user')->whereIn('branch_id', $branches)->distinct()->pluck('user_id');
    $roles = DB::table('users')->whereIn('id', $users)->pluck('role_id');
    DB::table('branch_user')->whereIn('user_id', $users)->delete();
    DB::table('users')->whereIn('id', $users)->delete();
    DB::table('roles')->whereIn('id', $roles)->delete();
    DB::table('branches')->whereIn('id', $branches)->delete();
});

/** @param  list<array<string, mixed>>  $rows */
function transferPerfInsert(string $table, array $rows): void
{
    foreach (array_chunk($rows, 2000) as $chunk) {
        DB::table($table)->insert($chunk);
    }
}

it('times the transfer reads of a large shop', function () {
    $branches = array_map(fn (string $code) => Branch::factory()->create(['code' => $code]), TRANSFER_PERF_CODES);
    $role = Role::factory()->create(['permissions' => ['products.view', 'stock.transfer', 'costs.view']]);
    $user = User::factory()->create(['role_id' => $role->id]);
    $user->branches()->attach(array_map(fn (Branch $branch) => $branch->id, $branches));
    $at = now();
    $ulid = fn (): string => strtolower((string) Str::ulid());
    [$products, $variants, $levels] = [[], [], []];

    for ($p = 0; $p < 2000; $p++) {
        $id = $ulid();
        $products[] = ['id' => $id, 'code' => sprintf('TF-%06d', $p), 'kind' => 'frame', 'name' => "Frame {$p}",
            'name_search' => "frame {$p}", 'price' => '500', 'created_at' => $at, 'updated_at' => $at];
        $variants[] = ['id' => $ulid(), 'product_id' => $id, 'sku' => sprintf('TFV-%05d', $p), 'signature' => 's',
            'created_at' => $at, 'updated_at' => $at];
    }

    foreach ($branches as $branch) {
        foreach ($variants as $variant) {
            $levels[] = ['branch_id' => $branch->id, 'variant_id' => $variant['id'], 'quantity' => 50, 'avg_cost' => '100'];
        }
    }

    transferPerfInsert('products', $products);
    transferPerfInsert('product_variants', $variants);
    transferPerfInsert('stock_levels', $levels);
    [$transfers, $lines] = [[], []];

    for ($t = 0; $t < 30000; $t++) {
        $from = $branches[$t % 5];
        $to = $branches[($t + 1 + intdiv($t, 5) % 4) % 5];
        $status = match (true) {
            $t % 10 === 0 => 'sent',
            $t % 10 === 1 => 'cancelled',
            default => 'received',
        };
        $id = $ulid();
        $sent = $at->copy()->subMinutes(30000 - $t);
        $transfers[] = ['id' => $id, 'number' => sprintf('TR-%s-2027-%06d', $from->code, $t), 'from_branch_id' => $from->id,
            'to_branch_id' => $to->id, 'status' => $status, 'sent_by' => $user->id, 'sent_at' => $sent,
            'received_by' => $status === 'received' ? $user->id : null, 'received_at' => $status === 'received' ? $sent : null,
            'created_at' => $sent];

        for ($l = 0; $l < 4; $l++) {
            $lines[] = ['id' => $ulid(), 'stock_transfer_id' => $id, 'variant_id' => $variants[($t * 4 + $l) % 2000]['id'],
                'quantity' => 1 + $l, 'unit_cost' => '100'];
        }
    }

    transferPerfInsert('stock_transfers', $transfers);
    transferPerfInsert('stock_transfer_lines', $lines);
    DB::statement('analyze table stock_transfers, stock_transfer_lines, stock_levels, products, product_variants');
    $this->actingAs($user, 'sanctum');
    $here = $branches[0]->id;
    $reads = [
        'transfers all' => '/api/stock/transfers',
        'transfers all page 50' => '/api/stock/transfers?page=50&per_page=100',
        'transfers out' => '/api/stock/transfers?direction=out',
        'transfers in sent' => '/api/stock/transfers?direction=in&status=sent',
        'transfers status sent' => '/api/stock/transfers?status=sent',
        'transfer show' => '/api/stock/transfers/'.$transfers[29995]['id'],
        'stock (in transit)' => '/api/stock?per_page=100',
        'stock page 15' => '/api/stock?per_page=100&page=15',
    ];
    $out = "\n";
    $slow = [];

    foreach ($reads as $name => $path) {
        $request = fn () => $this->withHeader('X-Branch-Id', $here)->getJson($this->tenantUrl($path))->assertOk();
        $request();
        $times = [];

        for ($run = 0; $run < 5; $run++) {
            $start = hrtime(true);
            $request();
            $times[] = (hrtime(true) - $start) / 1e6;
        }

        sort($times);
        $out .= sprintf("%-24s %7.1f ms\n", $name, $times[2]);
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
