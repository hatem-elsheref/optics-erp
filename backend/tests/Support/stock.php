<?php

declare(strict_types=1);

use App\Modules\Auth\Models\Role;
use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Stock\Actions\MoveStock;
use App\Modules\Stock\Data\Move;
use App\Modules\Stock\Enums\MovementType;
use App\Modules\Stock\Models\StockLevel;
use App\Shared\Branching\CurrentBranch;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

// Shared by the stock API tests. `test()->branch` is the branch requests are made from.

/**
 * @param  list<string>  $permissions
 * @param  list<Branch>|null  $branches  default: the test's branch
 */
function stockClerk(array $permissions = ['products.view', 'stock.adjust', 'costs.view'], ?array $branches = null): User
{
    $user = User::factory()->create(['role_id' => Role::factory()->create(['permissions' => $permissions])->id]);
    $user->branches()->attach(array_map(fn (Branch $branch) => $branch->id, $branches ?? [test()->branch]));

    return $user;
}

/**
 * @param  array<string, mixed>  $product
 * @param  array<string, mixed>  $variant
 */
function shelfVariant(string $sku, array $product = [], array $variant = []): ProductVariant
{
    return Product::query()
        ->create(['kind' => 'frame', 'code' => 'P-'.$sku, 'name' => $sku, 'price' => '100', ...$product])
        ->variants()->create(['sku' => $sku, 'signature' => $sku, ...$variant]);
}

/** Puts stock on a branch's shelf; with `$keep` false it goes out again, leaving an empty level. */
function stockUp(Branch $branch, ProductVariant $variant, int $quantity, string $cost, bool $keep = true): void
{
    app(CurrentBranch::class)->set($branch);
    $moves = [new Move($variant->id, MovementType::Opening, $quantity, $cost, 'stock_adjustment', str_repeat('1', 26))];

    if (! $keep) {
        $moves[] = new Move($variant->id, MovementType::AdjustmentOut, $quantity, null, 'stock_adjustment', str_repeat('1', 26));
    }

    DB::transaction(fn () => app(MoveStock::class)->handle($branch->id, $moves));
    app(CurrentBranch::class)->clear();
}

function levelAt(Branch $branch, ProductVariant $variant): ?StockLevel
{
    return StockLevel::query()->acrossBranches()->where(['branch_id' => $branch->id, 'variant_id' => $variant->id])->first();
}

/**
 * @param  list<array<string, mixed>>  $lines
 * @param  array<string, mixed>  $extra
 */
function adjust(string $reason, array $lines, array $extra = []): TestResponse
{
    return test()->withHeader('X-Branch-Id', test()->branch->id)->postJson(test()->tenantUrl('/api/stock/adjustments'), [
        'reason' => $reason, 'adjusted_on' => now('Africa/Cairo')->toDateString(), 'lines' => $lines, ...$extra,
    ]);
}

function stockGet(string $path, ?Branch $branch = null): TestResponse
{
    return test()->withHeader('X-Branch-Id', ($branch ?? test()->branch)->id)->getJson(test()->tenantUrl('/api'.$path));
}

/** Every level holds exactly the sum of its movements, per branch and variant (none moved: zero). */
function expectStockConsistent(): void
{
    $key = fn (object $row): string => $row->branch_id.' '.$row->variant_id;
    $moved = DB::table('stock_movements')->groupBy('branch_id', 'variant_id')
        ->selectRaw('branch_id, variant_id, sum(quantity) as total')->get()
        ->mapWithKeys(fn (object $row): array => [$key($row) => (int) $row->total]);
    $held = DB::table('stock_levels')->get()
        ->mapWithKeys(fn (object $row): array => [$key($row) => (int) $row->quantity]);

    foreach ($moved->keys()->merge($held->keys())->unique() as $pair) {
        expect([$pair => $held->get($pair, 0)])->toBe([$pair => $moved->get($pair, 0)]);
    }
}

function expectCode(TestResponse $response, string $field, string $code): void
{
    $response->assertUnprocessable();
    expect($response->json('errors')[$field][0]['code'] ?? $response->json('errors'))->toBe($code);
}
