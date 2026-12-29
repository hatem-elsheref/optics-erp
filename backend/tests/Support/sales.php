<?php

declare(strict_types=1);

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Customers\Models\Customer;
use App\Modules\Sales\Actions\PostCustomerEntry;
use App\Modules\Sales\Enums\CustomerLedgerType;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

// Shared by the sales tests. `test()->branch` is the branch requests are made from.

/** @param  list<string>  $permissions */
function salesClerk(array $permissions = ['customers.view', 'customers.manage']): User
{
    $user = User::factory()->create(['role_id' => Role::factory()->create(['permissions' => $permissions])->id]);
    $user->branches()->attach(test()->branch->id);

    return $user;
}

/** @param  array<string, mixed>  $data */
function customerAccountWrite(string $method, string $path, array $data = []): TestResponse
{
    return test()->withHeader('X-Branch-Id', test()->branch->id)
        ->json($method, test()->tenantUrl('/api/customers'.$path), $data);
}

/**
 * Posts customer ledger entries as later documents will: owed more as an invoice, less as a payment.
 *
 * @param  array<string, string>  $entries  date => signed amount
 */
function postCustomerEntries(Customer $customer, array $entries, ?string $branchId = null): void
{
    foreach ($entries as $on => $amount) {
        DB::transaction(fn () => app(PostCustomerEntry::class)->handle(
            Customer::lockForPosting($customer->id),
            str_starts_with($amount, '-') ? CustomerLedgerType::Payment : CustomerLedgerType::Invoice,
            $amount,
            CarbonImmutable::parse($on),
            $branchId,
            'test',
            str_repeat('1', 26),
        ));
    }
}

/** Every customer's balance equals the sum of their ledger (SQL sums decimals exactly), and their last balance_after. */
function expectCustomerLedgerConsistent(): void
{
    $sums = DB::table('customer_ledger')->groupBy('customer_id')->selectRaw('customer_id, sum(amount) as total')
        ->pluck('total', 'customer_id');

    foreach (DB::table('customers')->get(['id', 'balance']) as $customer) {
        $last = DB::table('customer_ledger')->where('customer_id', $customer->id)
            ->orderByDesc('created_at')->orderByDesc('id')->value('balance_after');
        expect([$customer->id => $customer->balance])->toBe([$customer->id => (string) ($sums[$customer->id] ?? '0.00')])
            ->and($last ?? '0.00')->toBe($customer->balance);
    }
}
