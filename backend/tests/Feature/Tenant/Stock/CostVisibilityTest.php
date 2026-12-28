<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;

beforeEach(function () {
    $this->branch = Branch::factory()->create(['code' => 'A']);
    $this->actingAs(stockClerk(), 'sanctum');
    $this->variant = shelfVariant('V-1');
    $this->adjustment = adjust('opening', [['variant_id' => $this->variant->id, 'quantity' => 5, 'unit_cost' => '10']])
        ->assertCreated()->json('data.id');
});

afterEach(fn () => expectStockConsistent());

/** @return list<string> every key anywhere in the answer */
function keysIn(mixed $json): array
{
    if (! is_array($json)) {
        return [];
    }

    $keys = array_values(array_filter(array_keys($json), is_string(...)));

    foreach ($json as $value) {
        $keys = [...$keys, ...keysIn($value)];
    }

    return $keys;
}

/** @return list<string> */
function costPaths(): array
{
    $variant = test()->variant;

    return [
        '/stock',
        "/variants/{$variant->id}/stock",
        "/variants/{$variant->id}/movements",
        '/stock/adjustments',
        '/stock/adjustments/'.test()->adjustment,
        "/products/{$variant->product_id}",
    ];
}

it('leaves every cost out without costs.view', function () {
    $this->actingAs(stockClerk(['products.view']), 'sanctum');

    foreach (costPaths() as $path) {
        $response = stockGet($path)->assertOk();

        expect(array_intersect(keysIn($response->json()), ['avg_cost', 'unit_cost', 'value', 'avg_cost_after']))
            ->toBe([], $path);
    }

    stockGet('/stock/valuation')->assertForbidden();
});

it('shows them with it', function () {
    expect(keysIn(stockGet('/stock')->json()))->toContain('avg_cost', 'value')
        ->and(keysIn(stockGet("/variants/{$this->variant->id}/movements")->json()))->toContain('unit_cost', 'avg_cost_after')
        ->and(keysIn(stockGet("/stock/adjustments/{$this->adjustment}")->json()))->toContain('unit_cost');
});
