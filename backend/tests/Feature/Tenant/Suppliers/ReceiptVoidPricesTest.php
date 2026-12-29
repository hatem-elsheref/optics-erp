<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Suppliers\Models\Supplier;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

// The last price per supplier and variant after a void: the newest posted receipt left, or none.

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI']);
    $this->actingAs(receiptClerk(), 'sanctum');
    $this->supplier = Supplier::factory()->create();
    $this->a = shelfVariant('V-1');
});

/** @return array{0: string, 1: string}|null cost and date of the recorded last price */
function lastPrice(): ?array
{
    $row = DB::table('supplier_variant_prices')
        ->where(['supplier_id' => test()->supplier->id, 'variant_id' => test()->a->id])->first();

    return $row === null ? null : [$row->last_unit_cost, $row->last_received_on];
}

function boughtOn(string $on, string $cost): string
{
    return postedReceipt(test()->supplier, [[test()->a, 1, $cost]], ['received_on' => $on]);
}

function voided(string $id): void
{
    receiptWrite('POST', "/{$id}/void", ['reason' => 'x'])->assertOk();
}

it('goes back to the receipt before when the newest is voided', function () {
    boughtOn('2027-03-01', '10');
    $newer = boughtOn('2027-03-08', '12');
    expect(lastPrice())->toBe(['12.0000', '2027-03-08']);

    voided($newer);

    expect(lastPrice())->toBe(['10.0000', '2027-03-01']);
});

it('forgets the price when the only receipt is voided', function () {
    voided(boughtOn('2027-03-08', '12'));

    expect(lastPrice())->toBeNull();
});

it('lets a later receipt dated before a voided one become the last price', function () {
    voided(boughtOn('2027-03-08', '12'));
    boughtOn('2027-03-02', '9');

    expect(lastPrice())->toBe(['9.0000', '2027-03-02']);
});

it('takes the newest saved of two on the same day, and its last line', function () {
    boughtOn('2027-03-01', '7');
    $this->travel(1)->minutes();
    postedReceipt($this->supplier, [[$this->a, 1, '8'], [$this->a, 1, '8.5']], ['received_on' => '2027-03-01']);
    $voided = boughtOn('2027-03-09', '20');

    voided($voided);

    expect(lastPrice())->toBe(['8.5000', '2027-03-01']);
});

it('voids 50 lines in as many queries as 2, updating some prices and dropping the others', function () {
    $variants = array_map(fn (int $i) => shelfVariant("L-{$i}"), range(1, 50));
    $lines = fn (int $count): array => array_map(fn ($variant): array => [$variant, 1, '5'], array_slice($variants, 0, $count));
    // Half of them were bought before, so their price is kept; the rest are forgotten.
    postedReceipt($this->supplier, array_values(array_filter($lines(50), fn (int $i): bool => $i % 2 === 0, ARRAY_FILTER_USE_KEY)),
        ['received_on' => '2027-03-01']);
    $count = function (int $size) use ($lines): int {
        $id = postedReceipt($this->supplier, $lines($size), ['received_on' => '2027-03-05']);
        DB::connection('tenant')->enableQueryLog();
        DB::connection('tenant')->flushQueryLog();
        voided($id);
        DB::connection('tenant')->disableQueryLog();

        return count(DB::connection('tenant')->getQueryLog());
    };

    $two = $count(2);
    $fifty = $count(50);

    // 36: the answer's receipt also reads its lines' shelves (one grouped read, ShowReceipt); a void receipt cannot
    // have returns, so its returned units are not read.
    expect($fifty)->toBe($two)->and($fifty)->toBeLessThanOrEqual(36)
        ->and(DB::table('supplier_variant_prices')->where('supplier_id', $this->supplier->id)->count())->toBe(25)
        ->and(DB::table('supplier_variant_prices')->where('last_received_on', '2027-03-01')->count())->toBe(25);
});
