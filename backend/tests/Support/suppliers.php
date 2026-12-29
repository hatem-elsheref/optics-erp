<?php

declare(strict_types=1);

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Suppliers\Actions\PostSupplierEntry;
use App\Modules\Suppliers\Enums\LedgerType;
use App\Modules\Suppliers\Models\Supplier;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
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
