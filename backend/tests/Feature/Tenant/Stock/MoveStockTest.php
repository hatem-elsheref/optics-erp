<?php

declare(strict_types=1);

use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Stock\Actions\MoveStock;
use App\Modules\Stock\Data\Move;
use App\Modules\Stock\Enums\MovementType;
use App\Modules\Stock\Models\StockLevel;
use App\Modules\Stock\Models\StockMovement;
use App\Modules\Stock\StockInsufficient;
use App\Modules\Stock\StockRefusal;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Http\ApiError;
use Illuminate\Contracts\Debug\ExceptionHandler;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

beforeEach(function () {
    $this->branch = Branch::factory()->create(['code' => 'MAADI']);
    app(CurrentBranch::class)->set($this->branch);
    $this->user = User::factory()->create();
    $this->actingAs($this->user, 'sanctum');
    $this->variant = stocked('V-0000001');
});

afterEach(fn () => expectStockConsistent());

/** @param  array<string, mixed>  $product */
function stocked(string $sku, array $product = []): ProductVariant
{
    return Product::query()
        ->create(['kind' => 'frame', 'code' => 'P-'.$sku, 'name' => $sku, 'price' => '100', ...$product])
        ->variants()->create(['sku' => $sku, 'signature' => $sku]);
}

function move(MovementType $type, int $quantity, ?string $cost = null, ?ProductVariant $variant = null): Move
{
    return new Move(($variant ?? test()->variant)->id, $type, $quantity, $cost, 'stock_adjustment', str_repeat('1', 26), 'why');
}

/** @return list<StockMovement> */
function moveStock(Move ...$moves): array
{
    return DB::transaction(fn (): array => app(MoveStock::class)->handle(test()->branch->id, array_values($moves)));
}

function levelOf(?ProductVariant $variant = null): ?StockLevel
{
    return StockLevel::query()->where('variant_id', ($variant ?? test()->variant)->id)->first();
}

it('averages inbound costs and carries the average outwards', function () {
    moveStock(move(MovementType::Receipt, 10, '100.0000'));
    moveStock(move(MovementType::Opening, 10, '130.0000'));

    expect(levelOf()->quantity)->toBe(20)->and(levelOf()->avg_cost)->toBe('115.0000');

    [$out] = moveStock(move(MovementType::Damaged, 5));

    expect(levelOf()->quantity)->toBe(15)
        ->and(levelOf()->avg_cost)->toBe('115.0000')
        ->and($out->refresh()->quantity)->toBe(-5)
        ->and($out->unit_cost)->toBe('115.0000')
        ->and($out->quantity_after)->toBe(15)
        ->and($out->avg_cost_after)->toBe('115.0000')
        ->and($out->type)->toBe(MovementType::Damaged)
        ->and($out->branch_id)->toBe($this->branch->id)
        ->and($out->user_id)->toBe($this->user->id)
        ->and($out->source_type)->toBe('stock_adjustment')
        ->and($out->source_id)->toBe(str_repeat('1', 26))
        ->and($out->note)->toBe('why')
        ->and($out->occurred_at)->not->toBeNull()
        ->and($out->created_at)->not->toBeNull();
});

it('rounds the average half up at four places', function () {
    moveStock(move(MovementType::Receipt, 1, '1.0000'), move(MovementType::Receipt, 2, '2.0000'));

    expect(levelOf()->avg_cost)->toBe('1.6667');

    moveStock(move(MovementType::Receipt, 1, '0.0001'), move(MovementType::Receipt, 4, '0'));

    // (3 × 1.6667 + 0.0001) / 4 = 1.25005 → 1.2501; then 4 × 1.2501 / 8 = 0.62505 → 0.6251
    expect(levelOf()->avg_cost)->toBe('0.6251');
});

it('takes a return at its own cost out of the average', function () {
    moveStock(move(MovementType::Receipt, 10, '100.0000'), move(MovementType::Receipt, 10, '130.0000'));

    [$return] = moveStock(move(MovementType::SupplierReturn, 10, '130.0000'));

    expect(levelOf()->avg_cost)->toBe('100.0000')
        ->and($return->unit_cost)->toBe('130.0000')
        ->and($return->avg_cost_after)->toBe('100.0000');
});

it('keeps the average when everything is gone, and restarts from the next receipt', function () {
    moveStock(move(MovementType::Receipt, 20, '115.0000'));
    moveStock(move(MovementType::ReceiptVoid, 20, '130.0000'));

    expect(levelOf()->quantity)->toBe(0)->and(levelOf()->avg_cost)->toBe('115.0000');

    moveStock(move(MovementType::AdjustmentIn, 2, '50.0000'));

    expect(levelOf()->avg_cost)->toBe('50.0000');
});

it('never lets the average go below zero', function () {
    moveStock(move(MovementType::Receipt, 10, '100.0000'));
    moveStock(move(MovementType::SupplierReturn, 5, '300.0000'));

    expect(levelOf()->avg_cost)->toBe('0.0000');
});

it('refuses to take more than is there and writes nothing', function () {
    $other = stocked('V-0000002');
    moveStock(move(MovementType::Receipt, 5, '10.0000'));

    try {
        moveStock(move(MovementType::Receipt, 1, '9.0000', $other), move(MovementType::AdjustmentOut, 6));
        $this->fail('Taken.');
    } catch (StockInsufficient $e) {
        expect($e->variantId)->toBe($this->variant->id)
            ->and($e->available)->toBe(5)
            ->and($e->move)->toBe(1);
    }

    expect(levelOf()->quantity)->toBe(5)
        ->and(levelOf($other))->toBeNull()
        ->and(StockMovement::query()->count())->toBe(1);
});

it('counts the earlier moves of the same call', function () {
    moveStock(move(MovementType::Receipt, 3, '10.0000'));

    expect(fn () => moveStock(move(MovementType::Damaged, 2), move(MovementType::Damaged, 2)))
        ->toThrow(fn (StockInsufficient $e) => expect($e->available)->toBe(1));
});

it('answers stock_insufficient with what is available', function () {
    $render = function (Throwable $e): array {
        $request = Request::create('/api/anything', server: ['HTTP_ACCEPT' => 'application/json']);
        $response = app(ExceptionHandler::class)->render($request, $e);

        return [$response->getStatusCode(), json_decode((string) $response->getContent(), true)['errors']];
    };

    try {
        moveStock(move(MovementType::Damaged, 1));
        $this->fail('Taken.');
    } catch (StockInsufficient $e) {
        $entry = [['code' => 'stock_insufficient', 'params' => ['available' => 0]]];

        expect($e)->toBeInstanceOf(ApiError::class)
            ->and($render($e))->toBe([422, ['quantity' => $entry]])
            ->and($render($e->forField('lines.2.quantity')))->toBe([422, ['lines.2.quantity' => $entry]])
            ->and($e->forField('x')->variantId)->toBe($this->variant->id);
    }
});

it('refuses every move of an ordered product', function (MovementType $type) {
    $variant = stocked('V-0000009', ['kind' => 'spectacle_lens', 'stock_mode' => 'ordered']);

    expect(fn () => moveStock(move($type, 1, '1.0000', $variant)))
        ->toThrow(fn (ApiError $e) => expect($e->errorCode)->toBe('product_ordered_no_stock'));
    expect(levelOf($variant))->toBeNull()->and(StockMovement::query()->count())->toBe(0);
})->with(MovementType::cases());

it('takes nothing more into an archived product', function (MovementType $type) {
    $this->variant->product->update(['archived_at' => now()]);

    expect(fn () => moveStock(move($type, 1, '1.0000')))
        ->toThrow(fn (ApiError $e) => expect($e->errorCode)->toBe('product_archived'));
    expect(levelOf())->toBeNull()->and(StockMovement::query()->count())->toBe(0);
})->with(array_values(array_filter(MovementType::cases(), fn (MovementType $type) => ! $type->takesArchived())));

it('lets what is left of an archived product go out', function (MovementType $type) {
    moveStock(move(MovementType::Receipt, 2, '10.0000'));
    $this->variant->product->update(['archived_at' => now()]);

    moveStock(move($type, 2));

    expect(levelOf()->quantity)->toBe(0)->and(StockMovement::query()->count())->toBe(2);
})->with(array_values(array_filter(MovementType::cases(), fn (MovementType $type) => ! $type->isInbound())));

it('takes nothing more into an archived variant', function (MovementType $type) {
    $this->variant->update(['archived_at' => now()]);

    expect(fn () => moveStock(move($type, 1, '1.0000')))
        ->toThrow(fn (ApiError $e) => expect([$e->errorCode, $e->field])->toBe(['variant_archived', 'variant_id']));
    expect(levelOf())->toBeNull()->and(StockMovement::query()->count())->toBe(0);
})->with(array_values(array_filter(MovementType::cases(), fn (MovementType $type) => ! $type->takesArchived())));

it('lets what is left of an archived variant go out', function (MovementType $type) {
    moveStock(move(MovementType::Receipt, 2, '10.0000'));
    $this->variant->update(['archived_at' => now()]);

    moveStock(move($type, 2));

    expect(levelOf()->quantity)->toBe(0)->and(StockMovement::query()->count())->toBe(2);
})->with(array_values(array_filter(MovementType::cases(), fn (MovementType $type) => ! $type->isInbound())));

it('takes back an archived item that was already the shop\'s, sent between branches', function (MovementType $type) {
    $this->variant->update(['archived_at' => now()]);
    $this->variant->product->update(['archived_at' => now()]);

    moveStock(move($type, 3, '12.5000'));

    expect(levelOf())->quantity->toBe(3)->avg_cost->toBe('12.5000');
})->with([MovementType::TransferIn, MovementType::TransferCancel]);

it('says which ways an archived item may still move', function () {
    $taking = array_values(array_filter(MovementType::cases(), fn (MovementType $type) => $type->takesArchived()));

    expect(array_map(fn (MovementType $type) => $type->value, $taking))->toBe([
        'supplier_return', 'adjustment_out', 'damaged', 'receipt_void', 'transfer_out', 'transfer_in', 'transfer_cancel',
        'sale', 'sale_return',
    ])->and(MovementType::TransferOut->isInbound())->toBeFalse()
        ->and(MovementType::TransferIn->isInbound())->toBeTrue()
        ->and(MovementType::TransferCancel->isInbound())->toBeTrue();
});

it('needs a cost where nothing is held at no average', function () {
    $other = stocked('V-0000002');

    expect(fn () => moveStock(move(MovementType::Receipt, 1, '1.0000'), move(MovementType::AdjustmentIn, 2, variant: $other)))
        ->toThrow(function (StockRefusal $e) {
            expect([$e->errorCode, $e->field, $e->move])->toBe(['cost_required', 'unit_cost', 1])
                ->and($e->forField('lines.1.unit_cost')->field)->toBe('lines.1.unit_cost');
        });
    expect(StockMovement::query()->count())->toBe(0);
});

it('comes in without a cost after an earlier move of the call gave one, or an average is left', function () {
    moveStock(move(MovementType::Receipt, 1, '4.0000'), move(MovementType::AdjustmentIn, 1));
    moveStock(move(MovementType::Damaged, 2));
    moveStock(move(MovementType::AdjustmentIn, 1));

    expect(levelOf()->quantity)->toBe(1)->and(levelOf()->avg_cost)->toBe('4.0000');
});

it('takes free stock back in without a cost while some is held', function () {
    moveStock(move(MovementType::Receipt, 1, '0'));
    moveStock(move(MovementType::AdjustmentIn, 1));

    expect(levelOf()->quantity)->toBe(2);
});

it('refuses a move that makes no sense', function (Closure $move) {
    expect(fn () => moveStock($move()))->toThrow(InvalidArgumentException::class);
})->with([
    'no quantity' => [fn () => move(MovementType::Damaged, 0)],
    'negative quantity' => [fn () => move(MovementType::Receipt, -1, '1.0000')],
    'inbound without cost' => [fn () => move(MovementType::Receipt, 1)],
    'negative cost' => [fn () => move(MovementType::Receipt, 1, '-1.0000')],
    'a cost past the column' => [fn () => move(MovementType::Receipt, 1, '10000000000')],
]);

it('refuses a variant that does not exist', function () {
    $missing = new Move((string) Str::ulid(), MovementType::Receipt, 1, '1', 'stock_adjustment', str_repeat('1', 26));

    expect(fn () => moveStock($missing))->toThrow(InvalidArgumentException::class);
});

it('moves only the current branch', function () {
    $elsewhere = Branch::factory()->create(['code' => 'NASR']);

    expect(fn () => DB::transaction(fn () => app(MoveStock::class)->handle($elsewhere->id, [move(MovementType::Receipt, 1, '1')])))
        ->toThrow(LogicException::class);
    expect(DB::table('stock_levels')->count())->toBe(0);
});

it('takes the level rows in variant id order, returning the movements as asked', function () {
    $ids = [$this->variant->id, stocked('V-0000002')->id, stocked('V-0000003')->id];
    rsort($ids);
    $moves = array_map(
        fn (string $id): Move => new Move($id, MovementType::Receipt, 1, '1', 'stock_adjustment', str_repeat('1', 26)),
        $ids,
    );

    DB::enableQueryLog();
    $movements = moveStock(...$moves);
    $upsert = collect(DB::getQueryLog())->first(fn (array $q): bool => str_starts_with($q['query'], 'insert into `stock_levels`'));
    DB::disableQueryLog();

    $sorted = $ids;
    sort($sorted);

    expect(array_values(array_intersect($upsert['bindings'], $ids)))->toBe($sorted)
        ->and(array_column($movements, 'variant_id'))->toBe($ids);
});

it('never changes or removes a movement', function () {
    [$movement] = moveStock(move(MovementType::Receipt, 1, '1.0000'));

    expect(fn () => $movement->update(['note' => 'other']))->toThrow(LogicException::class, 'immutable')
        ->and(fn () => $movement->delete())->toThrow(LogicException::class, 'immutable');
});

it('keeps every level equal to the sum of its movements', function () {
    $other = stocked('V-0000002');
    moveStock(move(MovementType::Opening, 10, '100.0000'), move(MovementType::Opening, 4, '20.0000', $other));
    moveStock(move(MovementType::Damaged, 3), move(MovementType::AdjustmentIn, 1, '22.5000', $other));
    moveStock(move(MovementType::SupplierReturn, 7, '100.0000'), move(MovementType::Receipt, 8, '90.0000'));
    moveStock(move(MovementType::AdjustmentOut, 5, variant: $other));
    expect(fn () => moveStock(move(MovementType::Damaged, 99)))->toThrow(StockInsufficient::class);

    foreach ([$this->variant, $other] as $variant) {
        expect(levelOf($variant)->quantity)
            ->toBe((int) StockMovement::query()->where('variant_id', $variant->id)->sum('quantity'));
    }

    expect(levelOf()->quantity)->toBe(8)->and(levelOf($other)->quantity)->toBe(0);
});

it('saves a level as that branch’s row only', function () {
    $elsewhere = Branch::factory()->create(['code' => 'NASR']);
    moveStock(move(MovementType::Receipt, 1, '1.0000'));
    DB::table('stock_levels')->insert(['branch_id' => $elsewhere->id, 'variant_id' => $this->variant->id]);

    levelOf()->update(['reorder_point' => 3]);

    expect(DB::table('stock_levels')->orderBy('quantity')->pluck('reorder_point')->all())->toBe([null, 3]);
});

it('cannot hold less than nothing, even past the model', function () {
    moveStock(move(MovementType::Receipt, 1, '1.0000'));

    expect(fn () => DB::table('stock_levels')->update(['quantity' => -1]))
        ->toThrow(QueryException::class, 'stock_levels_quantity_check');
});

it('takes a cost as large as the column holds', function () {
    moveStock(move(MovementType::Receipt, 1, '9999999999.9999'));

    expect(levelOf()->avg_cost)->toBe('9999999999.9999');
});

it('brings an adjustment without a cost in at the average', function () {
    moveStock(move(MovementType::Receipt, 3, '40.0000'));

    [$in] = moveStock(move(MovementType::AdjustmentIn, 2));

    expect($in->unit_cost)->toBe('40.0000')->and(levelOf()->avg_cost)->toBe('40.0000')->and(levelOf()->quantity)->toBe(5);
});

it('writes all movements of a call in one insert and returns them as saved', function () {
    DB::enableQueryLog();
    $movements = moveStock(move(MovementType::Receipt, 1, '1'), move(MovementType::Receipt, 2, '2'), move(MovementType::Damaged, 1));
    $inserts = array_filter(DB::getQueryLog(), fn (array $q): bool => str_starts_with($q['query'], 'insert into `stock_movements`'));
    DB::disableQueryLog();

    expect($inserts)->toHaveCount(1)
        ->and(array_column($movements, 'quantity'))->toBe([1, 2, -1])
        ->and(StockMovement::query()->orderBy('id')->pluck('id')->all())->toBe(array_column($movements, 'id'));

    foreach ($movements as $movement) {
        expect($movement->exists)->toBeTrue()
            ->and($movement->fresh()->getAttributes())->toMatchArray(array_diff_key($movement->getAttributes(), ['note' => 1]))
            ->and(fn () => $movement->update(['note' => 'x']))->toThrow(LogicException::class, 'immutable');
    }
});
