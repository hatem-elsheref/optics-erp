<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Suppliers\Models\Supplier;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI']);
    $this->other = Branch::factory()->create(['code' => 'NASR']);
    $this->clerk = receiptClerk();
    $this->clerk->branches()->attach($this->other->id);
    $this->actingAs($this->clerk, 'sanctum');
    $this->supplier = Supplier::factory()->create();
    $this->a = shelfVariant('V-1');
    $this->b = shelfVariant('V-2');
});

/** One query's worth of the show, counted. */
function showQueries(string $id): int
{
    DB::connection('tenant')->enableQueryLog();
    DB::connection('tenant')->flushQueryLog();
    receiptGet("/{$id}")->assertOk();

    return count(DB::connection('tenant')->getQueryLog());
}

it('says how many of each line went back already, in one grouped read', function () {
    $id = postedReceipt($this->supplier, [[$this->a, 3, '10'], [$this->b, 2, '20'], [$this->a, 1, '10']]);
    $before = showQueries($id);

    returnWrite(returnBody($this->supplier, [[$this->a, 2]], ['goods_receipt_id' => $id]))->assertCreated();
    returnWrite(returnBody($this->supplier, [[$this->a, 2], [$this->b, 1]], ['goods_receipt_id' => $id]))->assertCreated();

    $lines = receiptGet("/{$id}")->assertOk()->json('data.lines');
    expect(array_column($lines, 'returned_quantity'))->toBe([3, 1, 1])
        ->and(showQueries($id))->toBe($before);
});

it('gives each line the current branch shelf and whether its product is archived', function () {
    stockUp($this->branch, $this->a, 1, '5');
    DB::connection('tenant')->table('stock_levels')->where('variant_id', $this->a->id)->update(['location' => 'رف A']);
    $id = draftReceipt($this->supplier, [[$this->a, 1, '10'], [$this->b, 1, '10']]);
    $this->b->product->update(['archived_at' => now()]);

    $lines = receiptGet("/{$id}")->assertOk()->json('data.lines');
    expect(array_column($lines, 'location_here'))->toBe(['رف A', null])
        ->and($lines[0]['returned_quantity'])->toBe(0)
        ->and($lines[0]['product']['archived_at'])->toBeNull()
        ->and($lines[1]['product']['archived_at'])->not->toBeNull();

    // From another branch the shelf is that branch's (none there).
    $this->withHeader('X-Branch-Id', $this->other->id)->getJson($this->tenantUrl("/api/receipts/{$id}"))
        ->assertOk()->assertJsonPath('data.lines.0.location_here', null);
});

it('reads one receipt in a fixed number of queries', function () {
    $small = postedReceipt($this->supplier, [[$this->a, 1, '10']]);
    $big = postedReceipt($this->supplier, [[$this->a, 1, '10'], [$this->b, 1, '10'], [shelfVariant('V-3'), 1, '10']]);

    expect(showQueries($big))->toBe(showQueries($small))->and(showQueries($small))->toBeLessThanOrEqual(13);
});

it('reads returned units only for a posted receipt: never for a draft or a void one', function () {
    $readsReturns = function (string $id): bool {
        DB::connection('tenant')->enableQueryLog();
        DB::connection('tenant')->flushQueryLog();
        receiptGet("/{$id}")->assertOk()->assertJsonPath('data.lines.0.returned_quantity', 0);
        $sql = array_column(DB::connection('tenant')->getQueryLog(), 'query');
        DB::connection('tenant')->disableQueryLog();

        return array_filter($sql, fn (string $query): bool => str_contains($query, 'supplier_return_lines')) !== [];
    };
    $draft = draftReceipt($this->supplier, [[$this->a, 1, '10']]);
    $posted = postedReceipt($this->supplier, [[$this->a, 1, '10']]);
    $void = postedReceipt($this->supplier, [[$this->b, 1, '10']]);
    receiptWrite('POST', "/{$void}/void", ['reason' => 'x'])->assertOk();

    expect($readsReturns($draft))->toBeFalse()
        ->and($readsReturns($void))->toBeFalse()
        ->and($readsReturns($posted))->toBeTrue();
});
