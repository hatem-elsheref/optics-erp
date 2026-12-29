<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Stock\Actions\MoveStock;
use App\Modules\Stock\Data\Move;
use App\Modules\Stock\Enums\MovementType;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Support\SpreadDiscount;
use App\Shared\Branching\CurrentBranch;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

// Found in review: stock must be worth exactly what the supplier ledger owes for the goods, after the discount, and a
// void must take exactly that value back out.

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI']);
    $this->actingAs(receiptClerk(), 'sanctum');
    $this->supplier = Supplier::factory()->create();
});

afterEach(function () {
    expectStockConsistent();
    expectLedgerConsistent();
    expectAllocationsConsistent();
});

/**
 * Posts a receipt of these lines (quantity, unit cost), checks the value in, voids it, checks the value out.
 *
 * @param  list<array{0: int, 1: string}>  $lines
 */
function postAndVoidExactly(array $lines, string $discount): void
{
    $variants = array_map(static fn (int $i) => shelfVariant('V-'.uniqid().$i), array_keys($lines));
    $id = draftReceipt(test()->supplier, array_map(
        static fn (array $line, int $i): array => [$variants[$i], $line[0], $line[1]],
        $lines,
        array_keys($lines),
    ), ['discount' => $discount]);
    $subtotal = SpreadDiscount::subtotal(array_map(static fn (array $line): array => ['qty' => $line[0], 'unit_cost' => $line[1]], $lines));
    $target = bcsub($subtotal, $discount, 4);

    receiptWrite('POST', "/{$id}/post")->assertOk();
    $in = DB::table('stock_movements')->where(['source_id' => $id, 'type' => 'receipt'])->get();
    expect(movementsValue($in))->toBe($target, json_encode([$lines, $discount]));

    receiptWrite('POST', "/{$id}/void", ['reason' => 'خطأ'])->assertOk();
    $out = DB::table('stock_movements')->where(['source_id' => $id, 'type' => 'receipt_void'])->get();
    expect(movementsValue($out))->toBe($target)
        ->and(DB::table('stock_levels')->whereIn('variant_id', array_map(fn ($v) => $v->id, $variants))->sum('quantity'))->toEqual(0);
}

it('posts and voids exactly', function (array $lines, string $discount) {
    postAndVoidExactly($lines, $discount);
})->with([
    '1000 × 1.2345 less 0.07' => [[[1000, '1.2345']], '0.07'],
    'a tiny line beside a large one' => [[[1000, '1.00'], [1, '0.01']], '0.04'],
    'Review Focus 3' => [[[7, '13.37'], [3, '9.99'], [11, '0.73']], '10.00'],
    'many units on many lines' => [[[1999, '0.3333'], [1250, '17.0001'], [3, '999.9999'], [777, '0.0007']], '1234.56'],
]);

it('posts and voids random receipts of many units exactly', function () {
    mt_srand(1229);

    foreach (range(1, 12) as $ignored) {
        $lines = array_map(
            static fn (): array => [mt_rand(1, 2000), sprintf('%d.%04d', mt_rand(0, 300), mt_rand(0, 9999))],
            range(1, mt_rand(1, 5)),
        );
        $subtotal = SpreadDiscount::subtotal(
            array_map(static fn (array $line): array => ['qty' => $line[0], 'unit_cost' => $line[1]], $lines),
        );
        postAndVoidExactly($lines, bcdiv(bcmul($subtotal, (string) mt_rand(0, 1000), 2), '1000', 2));
    }
});

it('refuses voiding a line split for its odd unit as a whole: what was there before the line', function () {
    $variant = shelfVariant('V-ODD');
    $id = draftReceipt($this->supplier, [[$variant, 1000, '1.2345']], ['discount' => '0.07']);
    receiptWrite('POST', "/{$id}/post")->assertOk();
    expect(DB::table('stock_movements')->where('source_id', $id)->count())->toBe(2);

    app(CurrentBranch::class)->set($this->branch);
    DB::transaction(fn () => app(MoveStock::class)->handle($this->branch->id, [
        new Move($variant->id, MovementType::AdjustmentOut, 1, null, 'stock_adjustment', str_repeat('1', 26)),
    ]));
    app(CurrentBranch::class)->clear();

    $response = receiptWrite('POST', "/{$id}/void", ['reason' => 'خطأ']);
    expectCode($response, 'lines.0.quantity', 'stock_insufficient');
    expect($response->json('errors')['lines.0.quantity'][0]['params']['available'])->toBe(999)
        ->and(DB::table('goods_receipts')->value('status'))->toBe('posted');
});
