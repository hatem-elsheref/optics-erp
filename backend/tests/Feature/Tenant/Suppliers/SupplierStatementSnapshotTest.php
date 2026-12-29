<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Suppliers\Models\Supplier;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\DB;
use Tests\Support\WithoutTenantTransaction;

// Real transactions and a second connection: the rows written here are deleted by hand.
uses(WithoutTenantTransaction::class);

beforeEach(function () {
    $this->branch = Branch::factory()->create(['code' => 'SNAP']);
    $this->clerk = supplierClerk(['suppliers.view']);
    $this->supplier = Supplier::factory()->create(['code' => 'S-SNAP-1']);
});

afterEach(function () {
    DB::table('supplier_ledger')->where('supplier_id', $this->supplier->id)->delete();
    DB::table('suppliers')->where('id', $this->supplier->id)->delete();
    DB::table('branch_user')->where('user_id', $this->clerk->id)->delete();
    DB::table('users')->where('id', $this->clerk->id)->delete();
    DB::table('roles')->where('id', $this->clerk->role_id)->delete();
    DB::table('branches')->where('id', $this->branch->id)->delete();
});

it('reads the opening line and the rows of the file from one snapshot', function () {
    postEntries($this->supplier, ['2027-01-01' => '100.00', '2027-03-01' => '10.00']);
    $this->actingAs($this->clerk, 'sanctum');
    config(['database.connections.writer' => config('database.connections.tenant')]);
    $written = false;

    // As soon as the opening has been added up, someone else saves a back-dated entry and one inside the range.
    DB::listen(function (QueryExecuted $query) use (&$written): void {
        if ($written || $query->connectionName === 'writer' || ! str_contains($query->sql, 'sum(`amount`)')) {
            return;
        }

        $written = true;

        foreach (['2027-01-02' => '50.00', '2027-03-02' => '5.00'] as $on => $amount) {
            DB::connection('writer')->table('supplier_ledger')->insert([
                'id' => str_pad(str_replace('-', '', $on), 26, '0'), 'supplier_id' => $this->supplier->id, 'type' => 'receipt',
                'amount' => $amount, 'balance_after' => '0', 'source_type' => 'test', 'source_id' => str_repeat('4', 26),
                'occurred_on' => $on, 'created_at' => now(),
            ]);
        }
    });

    $content = $this->get($this->tenantUrl("/api/suppliers/{$this->supplier->id}/statement/export?from=2027-02-01"))
        ->assertOk()->streamedContent();
    $rows = array_map(fn (string $line): array => str_getcsv($line, escape: ''), explode("\n", trim($content)));
    DB::purge('writer');

    expect($written)->toBeTrue()
        ->and($rows)->toHaveCount(3)
        ->and($rows[1][6])->toBe('100.00')
        ->and($rows[2][6])->toBe('110.00');
})->group('mysql');
