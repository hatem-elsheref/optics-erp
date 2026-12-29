<?php

declare(strict_types=1);

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Cash\Actions\PostCashMovement;
use App\Modules\Cash\Enums\CashMovementType;
use App\Modules\Cash\Support\OpenShiftLock;
use App\Shared\Branching\CurrentBranch;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;

// Shared by the cash drawer tests. `test()->branch` is the branch requests are made from.

/** @param  list<string>  $permissions */
function cashier(array $permissions = ['cash.operate']): User
{
    $user = User::factory()->create(['role_id' => Role::factory()->create(['permissions' => $permissions])->id]);
    $user->branches()->attach(test()->branch->id);

    return $user;
}

/** @param  array<string, mixed>  $data */
function cashWrite(string $path, array $data = []): TestResponse
{
    return test()->withHeader('X-Branch-Id', test()->branch->id)
        ->postJson(test()->tenantUrl('/api/cash'.$path), $data);
}

function cashGet(string $path): TestResponse
{
    return test()->withHeader('X-Branch-Id', test()->branch->id)->getJson(test()->tenantUrl('/api/cash'.$path));
}

/** Opens the branch's shift as `$user` (signed in from then on); returns its id. */
function openShiftAs(User $user, string $float = '500.00'): string
{
    test()->actingAs($user, 'sanctum');

    return cashWrite('/shifts', ['opening_float' => $float])->assertCreated()->json('data.id');
}

/** @param  array<string, mixed>  $extra */
function cashOut(string $type, string $amount, array $extra = []): TestResponse
{
    return cashWrite('/movements', ['type' => $type, 'amount' => $amount, 'reason' => 'نثريات', ...$extra]);
}

/** Every shift's expected cash is its opening float plus the sum of its movements (SQL sums decimals exactly). */
function expectDrawerConsistent(): void
{
    $shifts = DB::table('cash_shifts')
        ->leftJoin('cash_movements', 'cash_movements.shift_id', '=', 'cash_shifts.id')
        ->groupBy('cash_shifts.id', 'cash_shifts.opening_float', 'cash_shifts.expected_cash')
        ->selectRaw('cash_shifts.id, cash_shifts.expected_cash, cast(cash_shifts.opening_float + coalesce(sum(cash_movements.amount), 0)'
            .' as decimal(14,2)) as summed')
        ->get();

    foreach ($shifts as $shift) {
        expect($shift->expected_cash)->toBe((string) $shift->summed);
    }
}

/** A sale's cash, as the sales tasks will post it: inside a transaction, after OpenShiftLock. */
function cashIn(string $amount): void
{
    app(CurrentBranch::class)->set(test()->branch);
    DB::transaction(function () use ($amount): void {
        $shift = OpenShiftLock::forBranch(test()->branch->id);
        app(PostCashMovement::class)->handle($shift, CashMovementType::SalePayment, $amount, 'sales_invoice', (string) Str::ulid(), null);
    });
}
