<?php

declare(strict_types=1);

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\WithoutTenantTransaction;

/*
 * Timings of the supplier list on a large shop: 2,000 suppliers (a tenth archived) and 100,000 ledger entries. Run by
 * hand: `vendor/bin/pest tests/Perf --group=perf`. Prints each read's median of five. Committed rows, removed after.
 */
uses(WithoutTenantTransaction::class);

afterEach(function () {
    DB::table('supplier_ledger')->delete();
    DB::table('suppliers')->delete();
});

it('times the supplier list of a large shop', function () {
    $this->branch = Branch::factory()->create(['code' => 'SUP']);
    $at = now()->toDateTimeString();
    $suppliers = [];
    $ledger = [];

    for ($s = 1; $s <= 2000; $s++) {
        $id = strtolower((string) Str::ulid());
        $name = sprintf('Supplier %04d', $s);
        $suppliers[] = [
            'id' => $id, 'code' => sprintf('S-%06d', $s), 'name' => $name, 'name_search' => mb_strtolower($name),
            'mobile' => sprintf('+2010%08d', $s), 'mobile_search' => sprintf('10%08d', $s), 'balance' => (string) (50 * $s),
            'archived_at' => $s % 10 === 0 ? $at : null, 'created_at' => $at, 'updated_at' => $at,
        ];

        for ($e = 1; $e <= 50; $e++) {
            $ledger[] = [
                'id' => strtolower((string) Str::ulid()), 'supplier_id' => $id, 'type' => 'receipt', 'amount' => '1.00',
                'balance_after' => (string) $e, 'source_type' => 'test', 'source_id' => str_repeat('1', 26),
                'occurred_on' => now()->subDays(($s * 7 + $e) % 700)->toDateString(), 'created_at' => $at,
            ];
        }
    }

    foreach ([['suppliers', $suppliers], ['supplier_ledger', $ledger]] as [$table, $rows]) {
        foreach (array_chunk($rows, 2000) as $chunk) {
            DB::table($table)->insert($chunk);
        }
    }

    DB::statement('analyze table suppliers, supplier_ledger');
    $user = User::factory()->create(['role_id' => Role::factory()->create(['permissions' => ['suppliers.view']])->id]);
    $this->actingAs($user, 'sanctum');

    $reads = [
        'list by name' => '/api/suppliers',
        'list page 50' => '/api/suppliers?page=50',
        'owed most' => '/api/suppliers?sort=-balance',
        'last activity' => '/api/suppliers?sort=-last_activity',
        'archived' => '/api/suppliers?archived=1',
        'q=name' => '/api/suppliers?q=Supplier%2012',
        'q=phone digits' => '/api/suppliers?q=00001234',
        'q=code number' => '/api/suppliers?q=1234',
        'show' => null,
    ];
    $out = "\n";

    foreach ($reads as $name => $path) {
        $path ??= '/api/suppliers/'.$suppliers[1234]['id'];
        $this->getJson($this->tenantUrl($path))->assertOk();
        $times = [];

        for ($run = 0; $run < 5; $run++) {
            $start = hrtime(true);
            $this->getJson($this->tenantUrl($path))->assertOk();
            $times[] = (hrtime(true) - $start) / 1e6;
        }

        sort($times);
        $out .= sprintf("%-20s %7.1f ms\n", $name, $times[2]);
    }

    fwrite(STDERR, $out);
    Branch::whereKey($this->branch->id)->delete();
})->group('perf');
