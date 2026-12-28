<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Branches\Models\Branch;
use App\Modules\Stock\Enums\MovementType;
use App\Modules\Stock\Models\StockAdjustment;
use App\Modules\Stock\Models\StockMovement;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    $this->branch = Branch::factory()->create(['code' => 'maadi']);
    $this->year = CarbonImmutable::now('Africa/Cairo')->year;
    $this->actingAs(stockClerk(), 'sanctum');
    $this->first = shelfVariant('V-1');
    $this->second = shelfVariant('V-2');
});

afterEach(fn () => expectStockConsistent());

it('records opening stock: numbered, moved, audited', function () {
    $response = adjust('opening', [
        ['variant_id' => $this->first->id, 'quantity' => 5, 'unit_cost' => '100'],
        ['variant_id' => $this->second->id, 'quantity' => 2, 'unit_cost' => '12.3456'],
    ], ['note' => 'first count'])->assertCreated()
        ->assertJsonPath('data.number', "ADJ-MAADI-{$this->year}-000001")
        ->assertJsonPath('data.reason', 'opening')
        ->assertJsonPath('data.note', 'first count')
        ->assertJsonPath('data.branch.id', $this->branch->id)
        ->assertJsonPath('data.lines.0.quantity', 5)
        ->assertJsonPath('data.lines.0.unit_cost', '100.0000')
        ->assertJsonPath('data.lines.1.unit_cost', '12.3456')
        ->assertJsonPath('data.lines.0.variant.sku', 'V-1')
        ->assertJsonPath('data.lines.0.product.kind', 'frame');

    expect(levelAt($this->branch, $this->first))->quantity->toBe(5)->avg_cost->toBe('100.0000')
        ->and(levelAt($this->branch, $this->second))->quantity->toBe(2)
        ->and(StockMovement::query()->acrossBranches()->pluck('type')->unique()->values()->all())->toBe([MovementType::Opening])
        ->and(StockMovement::query()->acrossBranches()->pluck('source_id')->unique()->all())->toBe([$response->json('data.id')])
        ->and(StockMovement::query()->acrossBranches()->value('source_type'))->toBe('stock_adjustment')
        ->and(StockMovement::query()->acrossBranches()->value('note'))->toBe('first count');

    $audit = AuditEvent::query()->where('event', 'stock.adjusted')->sole();

    expect($audit->data)->toEqual(['number' => "ADJ-MAADI-{$this->year}-000001", 'lines' => 2, 'reason' => 'opening'])
        ->and($audit->subject_type)->toBe('stock_adjustment')
        ->and($audit->subject_id)->toBe($response->json('data.id'))
        ->and($audit->branch_id)->toBe($this->branch->id);
});

it('numbers per branch and year of the document date', function () {
    $line = [['variant_id' => $this->first->id, 'quantity' => 1, 'unit_cost' => '1']];
    adjust('opening', $line)->assertJsonPath('data.number', "ADJ-MAADI-{$this->year}-000001");
    adjust('opening', $line)->assertJsonPath('data.number', "ADJ-MAADI-{$this->year}-000002");
    adjust('opening', $line, ['adjusted_on' => '2020-03-01'])->assertJsonPath('data.number', 'ADJ-MAADI-2020-000001')
        ->assertJsonPath('data.adjusted_on', '2020-03-01');
});

it('writes all the lines in one insert, in the order entered', function () {
    DB::connection('tenant')->enableQueryLog();
    $response = adjust('opening', [
        ['variant_id' => $this->second->id, 'quantity' => 1, 'unit_cost' => '1'],
        ['variant_id' => $this->first->id, 'quantity' => 2, 'unit_cost' => '1'],
        ['variant_id' => $this->second->id, 'quantity' => 3, 'unit_cost' => '1'],
    ])->assertCreated();
    $inserts = array_filter(
        DB::connection('tenant')->getQueryLog(),
        fn (array $q): bool => str_starts_with($q['query'], 'insert into `stock_adjustment_lines`'),
    );

    expect($inserts)->toHaveCount(1)
        ->and(array_column($response->json('data.lines'), 'quantity'))->toBe([1, 2, 3]);
});

it('moves out what is damaged or lost, and signs corrections', function () {
    stockUp($this->branch, $this->first, 10, '50');

    adjust('damaged', [['variant_id' => $this->first->id, 'quantity' => 2]])->assertCreated()
        ->assertJsonPath('data.lines.0.quantity', -2)->assertJsonPath('data.lines.0.unit_cost', null);
    adjust('lost', [['variant_id' => $this->first->id, 'quantity' => 1]])->assertCreated();
    adjust('count_correction', [['variant_id' => $this->first->id, 'quantity' => -3]])->assertCreated();
    adjust('found', [['variant_id' => $this->first->id, 'quantity' => 4, 'unit_cost' => '80']])->assertCreated();
    adjust('other', [['variant_id' => $this->first->id, 'quantity' => 1, 'unit_cost' => '62']])->assertCreated();

    $moved = StockMovement::query()->acrossBranches()->orderBy('id')->get()
        ->map(fn (StockMovement $m) => [$m->type->value, $m->quantity]);

    expect($moved->all())
        ->toBe([
            ['opening', 10], ['damaged', -2], ['adjustment_out', -1], ['adjustment_out', -3], ['adjustment_in', 4],
            ['adjustment_in', 1],
        ])
        ->and(levelAt($this->branch, $this->first)->quantity)->toBe(9);
});

it('takes an inbound correction without a cost at the branch average', function () {
    stockUp($this->branch, $this->first, 3, '40');
    // Emptied, its average left behind.
    stockUp($this->branch, $this->second, 1, '5', false);

    adjust('count_correction', [
        ['variant_id' => $this->first->id, 'quantity' => 2],
        ['variant_id' => $this->second->id, 'quantity' => 1],
    ])->assertCreated()
        ->assertJsonPath('data.lines.0.unit_cost', '40.0000')
        ->assertJsonPath('data.lines.1.unit_cost', '5.0000');

    expect(levelAt($this->branch, $this->first))->quantity->toBe(5)->avg_cost->toBe('40.0000');
});

it('lets someone without costs.view correct counts but never state a cost', function () {
    stockUp($this->branch, $this->first, 3, '40');
    $this->actingAs(stockClerk(['products.view', 'stock.adjust']), 'sanctum');
    $line = ['variant_id' => $this->first->id, 'quantity' => 1];

    adjust('count_correction', [$line])->assertCreated()->assertJsonMissingPath('data.lines.0.unit_cost');
    expect(levelAt($this->branch, $this->first)->avg_cost)->toBe('40.0000');

    expectCode(adjust('count_correction', [[...$line, 'unit_cost' => '1']]), 'lines.0.unit_cost', 'prohibited');
    expectCode(adjust('opening', [$line]), 'reason', 'prohibited');
    expectCode(adjust('found', [$line]), 'reason', 'prohibited');
});

it('refuses to take more than there is, writing nothing', function () {
    stockUp($this->branch, $this->first, 2, '10');
    $before = StockMovement::query()->acrossBranches()->count();

    adjust('count_correction', [['variant_id' => $this->first->id, 'quantity' => -3]])->assertUnprocessable()
        ->assertJsonPath('errors', fn (array $errors) => $errors['lines.0.quantity'][0]
            === ['code' => 'stock_insufficient', 'params' => ['available' => 2]]);

    expect(StockMovement::query()->acrossBranches()->count())->toBe($before)
        ->and(StockAdjustment::query()->acrossBranches()->count())->toBe(0)
        ->and(DB::table('stock_adjustment_lines')->count())->toBe(0)
        ->and(AuditEvent::query()->where('event', 'stock.adjusted')->count())->toBe(0)
        ->and(levelAt($this->branch, $this->first)->quantity)->toBe(2);

    // The number goes back too.
    adjust('lost', [['variant_id' => $this->first->id, 'quantity' => 1]])
        ->assertJsonPath('data.number', "ADJ-MAADI-{$this->year}-000001");
});

it('names the line of a variant that cannot take stock', function () {
    $this->second->product->update(['archived_at' => now()]);

    expectCode(adjust('opening', [
        ['variant_id' => $this->first->id, 'quantity' => 1, 'unit_cost' => '1'],
        ['variant_id' => $this->second->id, 'quantity' => 1, 'unit_cost' => '1'],
    ]), 'lines.1.variant_id', 'product_archived');
    expect(StockMovement::query()->acrossBranches()->count())->toBe(0);
});

it('takes nothing into an archived variant, and lets what is left go', function () {
    stockUp($this->branch, $this->second, 2, '10');
    $this->second->update(['archived_at' => now()]);

    expectCode(adjust('count_correction', [
        ['variant_id' => $this->first->id, 'quantity' => 1, 'unit_cost' => '1'],
        ['variant_id' => $this->second->id, 'quantity' => 1],
    ]), 'lines.1.variant_id', 'variant_archived');
    expect(levelAt($this->branch, $this->first))->toBeNull();

    adjust('count_correction', [['variant_id' => $this->second->id, 'quantity' => -2]])->assertCreated();
});

it('asks a cost on the line when there is no average to come in at', function () {
    $line = ['variant_id' => $this->first->id, 'quantity' => 3];

    expectCode(adjust('count_correction', [$line]), 'lines.0.unit_cost', 'cost_required');
    expect(levelAt($this->branch, $this->first))->toBeNull()
        ->and(StockAdjustment::query()->acrossBranches()->count())->toBe(0);

    adjust('count_correction', [[...$line, 'unit_cost' => '7']])->assertCreated();
});

it('checks what it is sent', function (string $reason, array $line, string $field, string $code) {
    stockUp($this->branch, $this->first, 5, '10');

    expectCode(adjust($reason, [[...['variant_id' => $this->first->id, 'quantity' => 1], ...$line]]), $field, $code);
})->with([
    'opening without a cost' => ['opening', [], 'lines.0.unit_cost', 'required'],
    'found without a cost' => ['found', [], 'lines.0.unit_cost', 'required'],
    'opening going out' => ['opening', ['quantity' => -1, 'unit_cost' => '1'], 'lines.0.quantity', 'min'],
    'damaged as a negative' => ['damaged', ['quantity' => -1], 'lines.0.quantity', 'min'],
    'a cost on the way out' => ['damaged', ['unit_cost' => '1'], 'lines.0.unit_cost', 'prohibited'],
    'a cost on a correction down' => ['count_correction', ['quantity' => -1, 'unit_cost' => '1'], 'lines.0.unit_cost', 'prohibited'],
    'a correction of nothing' => ['count_correction', ['quantity' => 0], 'lines.0.quantity', 'not_in'],
    'half a piece' => ['other', ['quantity' => '1.5'], 'lines.0.quantity', 'integer'],
    'an oversize cost' => ['opening', ['unit_cost' => '10000000000'], 'lines.0.unit_cost', 'max'],
    'five decimals' => ['opening', ['unit_cost' => '1.00001'], 'lines.0.unit_cost', 'decimal'],
    'a signed cost' => ['opening', ['unit_cost' => '+1'], 'lines.0.unit_cost', 'regex'],
    'no such variant' => ['lost', ['variant_id' => '01aaaaaaaaaaaaaaaaaaaaaaaa'], 'lines.0.variant_id', 'exists'],
]);

it('takes any past date and no future one', function () {
    $line = [['variant_id' => $this->first->id, 'quantity' => 1, 'unit_cost' => '1']];
    $tomorrow = CarbonImmutable::now('Africa/Cairo')->addDay()->toDateString();

    expectCode(adjust('opening', $line, ['adjusted_on' => $tomorrow]), 'adjusted_on', 'date_in_future');
    expectCode(adjust('opening', $line, ['adjusted_on' => null]), 'adjusted_on', 'required');
    expectCode(adjust('opening', []), 'lines', 'required');
});

it('needs stock.adjust and a branch', function () {
    $line = [['variant_id' => $this->first->id, 'quantity' => 1, 'unit_cost' => '1']];
    $body = ['reason' => 'opening', 'adjusted_on' => '2026-01-01', 'lines' => $line];

    $this->withHeaders([])->postJson($this->tenantUrl('/api/stock/adjustments'), $body)->assertUnprocessable();

    $this->actingAs(stockClerk(['products.view', 'costs.view']), 'sanctum');
    adjust('opening', $line)->assertForbidden();
});

it('lists the current branch\'s adjustments and shows one from any branch the person may work in', function () {
    $other = Branch::factory()->create(['code' => 'DOKKI']);
    $line = [['variant_id' => $this->first->id, 'quantity' => 1, 'unit_cost' => '1']];
    $first = adjust('opening', $line)->json('data.id');
    $second = adjust('found', $line)->json('data.id');

    stockGet('/stock/adjustments')->assertOk()->assertJsonPath('meta.total', 2)
        ->assertJsonPath('data.0.id', $second)->assertJsonPath('data.1.id', $first)
        ->assertJsonPath('data.0.lines_count', 1)->assertJsonMissingPath('data.0.lines');
    stockGet("/stock/adjustments/{$first}")->assertOk()->assertJsonPath('data.lines.0.quantity', 1);

    $both = stockClerk();
    $both->branches()->attach($other->id);
    $this->actingAs($both, 'sanctum');
    stockGet('/stock/adjustments', $other)->assertOk()->assertJsonPath('meta.total', 0);
    stockGet("/stock/adjustments/{$first}", $other)->assertOk();

    $this->actingAs(stockClerk(branches: [$other]), 'sanctum');
    stockGet("/stock/adjustments/{$first}", $other)->assertNotFound();
});

it('keeps an adjustment and its lines as written', function () {
    $id = adjust('opening', [['variant_id' => $this->first->id, 'quantity' => 1, 'unit_cost' => '1']])->json('data.id');
    $adjustment = StockAdjustment::query()->acrossBranches()->findOrFail($id);
    $line = $adjustment->lines()->sole();

    expect(fn () => $adjustment->update(['note' => 'x']))->toThrow(LogicException::class, 'immutable')
        ->and(fn () => $line->delete())->toThrow(LogicException::class, 'immutable');
});
