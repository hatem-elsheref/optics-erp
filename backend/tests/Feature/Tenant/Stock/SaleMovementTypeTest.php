<?php

declare(strict_types=1);

use App\Modules\Auth\Models\User;
use App\Modules\Branches\Models\Branch;
use App\Modules\Stock\Actions\MoveStock;
use App\Modules\Stock\Data\Move;
use App\Modules\Stock\Enums\MovementType;
use App\Modules\Stock\Models\StockMovement;
use App\Modules\Stock\StockInsufficient;
use App\Shared\Branching\CurrentBranch;
use Illuminate\Support\Facades\DB;

// The movement types a sale and a customer return write (phase 3 spec §6.3, §6.6).

beforeEach(function () {
    $this->branch = Branch::factory()->create(['code' => 'MAADI']);
    app(CurrentBranch::class)->set($this->branch);
    $this->actingAs(User::factory()->create(), 'sanctum');
    $this->variant = shelfVariant('V-SALE-01');
    stockUp($this->branch, $this->variant, 10, '50.0000');
    app(CurrentBranch::class)->set($this->branch);
});

afterEach(fn () => expectStockConsistent());

function saleMove(MovementType $type, int $quantity, ?string $cost = null): Move
{
    return new Move(test()->variant->id, $type, $quantity, $cost, 'sales_invoice', str_repeat('2', 26));
}

/** @return list<StockMovement> */
function sell(Move ...$moves): array
{
    return DB::transaction(fn (): array => app(MoveStock::class)->handle(test()->branch->id, array_values($moves)));
}

it('sells out of stock at the branch average, leaving the average as it is', function () {
    stockUp($this->branch, $this->variant, 10, '70.0000');
    app(CurrentBranch::class)->set($this->branch);

    [$sale] = sell(saleMove(MovementType::Sale, 3));

    expect(MovementType::Sale->isInbound())->toBeFalse()
        ->and(MovementType::Sale->needsCost())->toBeFalse()
        ->and($sale->type)->toBe(MovementType::Sale)
        ->and($sale->quantity)->toBe(-3)
        ->and($sale->unit_cost)->toBe('60.0000')
        ->and($sale->quantity_after)->toBe(17)
        ->and(levelAt($this->branch, $this->variant)->avg_cost)->toBe('60.0000');
});

it('never sells below zero', function () {
    expect(fn () => sell(saleMove(MovementType::Sale, 11)))->toThrow(StockInsufficient::class);
    expect(levelAt($this->branch, $this->variant)->quantity)->toBe(10);
});

it('still sells what is left of an archived item', function () {
    $this->variant->update(['archived_at' => now()]);
    $this->variant->product->update(['archived_at' => now()]);

    sell(saleMove(MovementType::Sale, 10));

    expect(levelAt($this->branch, $this->variant)->quantity)->toBe(0);
});

it('takes a customer return back in at the cost it was sold at, which must be given', function () {
    expect(MovementType::SaleReturn->isInbound())->toBeTrue()
        ->and(MovementType::SaleReturn->needsCost())->toBeTrue()
        ->and(fn () => saleMove(MovementType::SaleReturn, 1))->toThrow(InvalidArgumentException::class);

    [$back] = sell(saleMove(MovementType::SaleReturn, 2, '62.5000'));

    // (10 × 50 + 2 × 62.5) / 12 = 52.0833…
    expect($back->type)->toBe(MovementType::SaleReturn)
        ->and($back->quantity)->toBe(2)
        ->and($back->unit_cost)->toBe('62.5000')
        ->and(levelAt($this->branch, $this->variant))->quantity->toBe(12)->avg_cost->toBe('52.0833');
});

it('takes back a sold item that was archived since: it was already the shop\'s', function () {
    $this->variant->update(['archived_at' => now()]);
    $this->variant->product->update(['archived_at' => now()]);

    sell(saleMove(MovementType::SaleReturn, 1, '50.0000'));

    expect(levelAt($this->branch, $this->variant)->quantity)->toBe(11);
});
