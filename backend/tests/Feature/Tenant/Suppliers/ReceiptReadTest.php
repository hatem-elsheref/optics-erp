<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Suppliers\Models\Supplier;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI', 'name' => 'المعادي']);
    $this->other = Branch::factory()->create(['code' => 'NASR', 'name' => 'مدينة نصر']);
    $this->clerk = receiptClerk();
    $this->clerk->branches()->attach($this->other->id);
    $this->actingAs($this->clerk, 'sanctum');
    $this->supplier = Supplier::factory()->create(['name' => 'النور']);
    $this->second = Supplier::factory()->create(['name' => 'الأمل']);
    $this->a = shelfVariant('V-1');
});

/** Posts a receipt in the given branch. */
function receiptIn(Branch $branch, Supplier $supplier, string $cost, array $extra = [], bool $post = true): string
{
    $body = receiptBody($supplier, [[test()->a, 1, $cost]], $extra);
    $id = test()->withHeader('X-Branch-Id', $branch->id)->postJson(test()->tenantUrl('/api/receipts'), $body)
        ->assertCreated()->json('data.id');

    if ($post) {
        test()->withHeader('X-Branch-Id', $branch->id)->postJson(test()->tenantUrl("/api/receipts/{$id}/post"))->assertOk();
    }

    return $id;
}

it('lists the current branch by default, every allowed branch on request', function () {
    $here = receiptIn($this->branch, $this->supplier, '10', ['supplier_invoice_no' => 'INV-9001']);
    $draft = receiptIn($this->branch, $this->second, '20', [], false);
    $there = receiptIn($this->other, $this->supplier, '30');

    $list = receiptGet()->assertOk();
    expect(array_column($list->json('data'), 'id'))->toEqualCanonicalizing([$here, $draft])
        ->and($list->json('meta.total'))->toBe(2);

    $row = collect($list->json('data'))->firstWhere('id', $here);
    expect($row)->toMatchArray(['number' => 'GRN-MAADI-2027-000001', 'status' => 'posted', 'payment_status' => 'unpaid', 'total' => '10.00',
        'paid' => '0.00', 'supplier_invoice_no' => 'INV-9001', 'lines_count' => 1])
        ->and($row['supplier'])->toBe(['id' => $this->supplier->id, 'code' => $this->supplier->code, 'name' => 'النور'])
        ->and($row['branch']['code'])->toBe('MAADI');

    expect(array_column(receiptGet('?all_branches=1')->json('data'), 'id'))->toEqualCanonicalizing([$here, $draft, $there])
        ->and(array_column(receiptGet('?status=draft')->json('data'), 'id'))->toBe([$draft])
        ->and(array_column(receiptGet("?supplier_id={$this->second->id}")->json('data'), 'id'))->toBe([$draft])
        ->and(array_column(receiptGet('?q=9001')->json('data'), 'id'))->toBe([$here])
        ->and(array_column(receiptGet('?q=MAADI-2027-000001')->json('data'), 'id'))->toBe([$here])
        ->and(array_column(receiptGet('?payment_status=unpaid,partial')->json('data'), 'id'))->toBe([$here])
        ->and(receiptGet('?payment_status=paid')->json('data'))->toBe([])
        ->and(receiptGet('?from=2027-03-11')->json('data'))->toBe([])
        ->and(count(receiptGet('?from=2027-03-10&to=2027-03-10')->json('data')))->toBe(2);

    expectCode(receiptGet('?status=lost'), 'status', 'in');
    expectCode(receiptGet('?payment_status=never'), 'payment_status', 'in');
});

it('sorts by date, then newest saved', function () {
    $old = receiptIn($this->branch, $this->supplier, '10', ['received_on' => '2027-01-01']);
    $new = receiptIn($this->branch, $this->supplier, '20', ['received_on' => '2027-03-01']);

    expect(array_column(receiptGet()->json('data'), 'id'))->toBe([$new, $old])
        ->and(array_column(receiptGet('?sort=received_on')->json('data'), 'id'))->toBe([$old, $new])
        ->and(array_column(receiptGet('?sort=-total')->json('data'), 'id'))->toBe([$new, $old]);
});

it('reads the list in a fixed number of queries', function () {
    foreach (range(1, 5) as $i) {
        receiptIn($this->branch, $this->supplier, (string) $i);
    }

    DB::connection('tenant')->enableQueryLog();
    DB::connection('tenant')->flushQueryLog();
    receiptGet()->assertOk();
    $five = count(DB::connection('tenant')->getQueryLog());

    receiptIn($this->branch, $this->second, '9');
    DB::connection('tenant')->flushQueryLog();
    receiptGet()->assertOk();

    expect(count(DB::connection('tenant')->getQueryLog()))->toBe($five)->and($five)->toBeLessThanOrEqual(12);
});

it('shows a receipt of any branch to suppliers.view, line costs only with costs.view or purchases.manage', function () {
    $id = receiptIn($this->other, $this->supplier, '12.5');

    receiptGet("/{$id}")->assertOk()->assertJsonPath('data.lines.0.unit_cost', '12.5000')
        ->assertJsonPath('data.lines.0.net_unit_cost', '12.5000');

    $viewer = receiptClerk(['suppliers.view']);
    $this->actingAs($viewer, 'sanctum');
    $response = receiptGet("/{$id}")->assertOk()->assertJsonPath('data.total', '12.50')->assertJsonPath('data.branch.code', 'NASR');
    expect(array_keys($response->json('data.lines.0')))->not->toContain('unit_cost', 'line_total', 'net_unit_cost');

    $this->actingAs(receiptClerk(['suppliers.view', 'costs.view']), 'sanctum');
    receiptGet("/{$id}")->assertJsonPath('data.lines.0.unit_cost', '12.5000');

    $this->actingAs(receiptClerk(['products.view']), 'sanctum');
    receiptGet("/{$id}")->assertForbidden();
    receiptGet()->assertForbidden();
});

it('gives the last prices of the asked variants to purchases.manage or costs.view', function () {
    receiptIn($this->branch, $this->supplier, '12.5');
    $b = shelfVariant('V-2');
    $path = "/api/suppliers/{$this->supplier->id}/prices?variant_ids={$this->a->id},{$b->id}";

    $this->getJson($this->tenantUrl($path))->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.variant_id', $this->a->id)
        ->assertJsonPath('data.0.last_unit_cost', '12.5000')
        ->assertJsonPath('data.0.last_received_on', '2027-03-10');

    $this->actingAs(receiptClerk(['suppliers.view']), 'sanctum');
    $this->getJson($this->tenantUrl($path))->assertForbidden();

    $this->actingAs(receiptClerk(['suppliers.view', 'costs.view']), 'sanctum');
    $this->getJson($this->tenantUrl($path))->assertOk();
    expectCode($this->getJson($this->tenantUrl("/api/suppliers/{$this->supplier->id}/prices")), 'variant_ids', 'required');
});
