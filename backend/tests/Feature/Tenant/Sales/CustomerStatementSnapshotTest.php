<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Customers\Models\Customer;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\DB;
use Tests\Support\WithoutTenantTransaction;

// Real transactions and a second connection: the rows written here are deleted by hand.
uses(WithoutTenantTransaction::class);

beforeEach(function () {
    $this->branch = Branch::factory()->create(['code' => 'CSNAP']);
    $this->clerk = salesClerk(['customers.view']);
    $this->customer = Customer::factory()->create(['created_branch_id' => $this->branch->id]);
});

afterEach(function () {
    DB::table('customer_ledger')->where('customer_id', $this->customer->id)->delete();
    DB::table('customers')->where('id', $this->customer->id)->delete();
    DB::table('users')->where('id', $this->customer->created_by)->delete();
    DB::table('branch_user')->where('user_id', $this->clerk->id)->delete();
    DB::table('users')->where('id', $this->clerk->id)->delete();
    DB::table('roles')->where('id', $this->clerk->role_id)->delete();
    DB::table('branches')->where('id', $this->branch->id)->delete();
});

it('reads the brought-forward line and the rows of the file from one snapshot', function () {
    postCustomerEntries($this->customer, ['2027-01-01' => '100.00', '2027-03-01' => '10.00']);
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
            DB::connection('writer')->table('customer_ledger')->insert([
                'id' => str_pad(str_replace('-', '', $on), 26, '0'), 'customer_id' => $this->customer->id, 'type' => 'invoice',
                'amount' => $amount, 'balance_after' => '0', 'source_type' => 'test', 'source_id' => str_repeat('4', 26),
                'occurred_on' => $on, 'created_at' => now(),
            ]);
        }
    });

    $content = $this->get($this->tenantUrl("/api/customers/{$this->customer->id}/statement/export?from=2027-02-01"))
        ->assertOk()->streamedContent();
    $rows = array_map(fn (string $line): array => str_getcsv($line, escape: ''), explode("\n", trim($content)));
    DB::purge('writer');

    expect($written)->toBeTrue()
        ->and($rows)->toHaveCount(3)
        ->and($rows[1][6])->toBe('100.00')
        ->and($rows[2][6])->toBe('110.00');
})->group('mysql');
