<?php

declare(strict_types=1);

use App\Modules\Audit\Models\AuditEvent;
use App\Modules\Branches\Models\Branch;
use App\Modules\Suppliers\Models\Supplier;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI', 'name' => 'المعادي']);
    $this->actingAs(receiptClerk(), 'sanctum');
    $this->supplier = Supplier::factory()->create(['name' => 'مصنع النور']);
    $this->frame = shelfVariant('V-1');
    $this->lens = shelfVariant('V-2');
});

afterEach(function () {
    expectStockConsistent();
    expectLedgerConsistent();
});

it('saves a draft with its totals, no stock and no ledger, and records it', function () {
    $response = receiptWrite('POST', '', receiptBody($this->supplier, [[$this->frame, 3, '100.50'], [$this->lens, 2, '12.3456']], [
        'supplier_invoice_no' => 'INV-77',
        'supplier_invoice_date' => '2027-03-08',
        'discount' => '10.00',
        'tax' => '14.25',
        'note' => 'أول شحنة',
    ]))->assertCreated();

    // 301.50 + 24.69 (24.6912 to the piaster) = 326.19; − 10 + 14.25.
    $response->assertJsonPath('data.number', null)
        ->assertJsonPath('data.status', 'draft')
        ->assertJsonPath('data.payment_status', null)
        ->assertJsonPath('data.supplier.id', $this->supplier->id)
        ->assertJsonPath('data.supplier.name', 'مصنع النور')
        ->assertJsonPath('data.branch.id', $this->branch->id)
        ->assertJsonPath('data.supplier_invoice_no', 'INV-77')
        ->assertJsonPath('data.supplier_invoice_date', '2027-03-08')
        ->assertJsonPath('data.received_on', '2027-03-10')
        ->assertJsonPath('data.subtotal', '326.19')
        ->assertJsonPath('data.discount', '10.00')
        ->assertJsonPath('data.tax', '14.25')
        ->assertJsonPath('data.total', '330.44')
        ->assertJsonPath('data.paid', '0.00')
        ->assertJsonPath('data.note', 'أول شحنة')
        ->assertJsonPath('data.lines.0.variant.sku', 'V-1')
        ->assertJsonPath('data.lines.0.quantity', 3)
        ->assertJsonPath('data.lines.0.unit_cost', '100.5000')
        ->assertJsonPath('data.lines.0.line_total', '301.50')
        ->assertJsonPath('data.lines.0.net_unit_cost', null)
        ->assertJsonPath('data.lines.1.line_total', '24.69');

    expect(DB::table('stock_movements')->count())->toBe(0)
        ->and(DB::table('supplier_ledger')->count())->toBe(0);

    $audit = AuditEvent::query()->where('event', 'receipt.created')->sole();
    expect($audit->subject_type)->toBe('goods_receipt')
        ->and($audit->subject_id)->toBe($response->json('data.id'))
        ->and($audit->data)->toMatchArray(['supplier_id' => $this->supplier->id, 'total' => '330.44', 'lines' => 2]);
});

it('replaces a draft with what is sent, and deletes it', function () {
    $id = draftReceipt($this->supplier, [[$this->frame, 1, '10'], [$this->lens, 1, '20']]);

    receiptWrite('PATCH', "/{$id}", receiptBody($this->supplier, [[$this->lens, 4, '5']], ['tax' => '1']))->assertOk()
        ->assertJsonCount(1, 'data.lines')
        ->assertJsonPath('data.lines.0.variant.sku', 'V-2')
        ->assertJsonPath('data.subtotal', '20.00')
        ->assertJsonPath('data.total', '21.00');

    expect(DB::table('goods_receipt_lines')->count())->toBe(1)
        ->and(AuditEvent::query()->where('event', 'receipt.updated')->count())->toBe(1);

    receiptWrite('DELETE', "/{$id}")->assertOk()->assertJsonPath('data', null);

    expect(DB::table('goods_receipts')->count())->toBe(0)
        ->and(DB::table('goods_receipt_lines')->count())->toBe(0)
        ->and(AuditEvent::query()->where('event', 'receipt.deleted')->count())->toBe(1);
});

it('refuses to edit or delete a posted receipt: not_draft', function () {
    $id = draftReceipt($this->supplier, [[$this->frame, 1, '10']]);
    receiptWrite('POST', "/{$id}/post")->assertOk();

    expectCode(receiptWrite('PATCH', "/{$id}", receiptBody($this->supplier, [[$this->frame, 2, '10']])), 'receipt', 'not_draft');
    expectCode(receiptWrite('DELETE', "/{$id}"), 'receipt', 'not_draft');
    expectCode(receiptWrite('POST', "/{$id}/post"), 'receipt', 'not_draft');

    expect(DB::table('goods_receipt_lines')->value('quantity'))->toBe(1);
});

it('validates the document', function () {
    $body = receiptBody($this->supplier, [[$this->frame, 1, '10']]);

    expectCode(receiptWrite('POST', '', [...$body, 'received_on' => '2027-03-11']), 'received_on', 'date_in_future');
    expectCode(receiptWrite('POST', '', [...$body, 'supplier_invoice_date' => '2027-03-11']), 'supplier_invoice_date', 'date_in_future');
    expectCode(receiptWrite('POST', '', [...$body, 'lines' => []]), 'lines', 'required');
    expectCode(receiptWrite('POST', '', [...$body, 'supplier_id' => str_repeat('0', 26)]), 'supplier_id', 'exists');
    expectCode(receiptWrite('POST', '', [...$body, 'discount' => '10.01']), 'discount', 'max');
    expectCode(receiptWrite('POST', '', [...$body, 'tax' => '-1']), 'tax', 'min');
    expectCode(receiptWrite('POST', '', receiptBody($this->supplier, [[$this->frame, 0, '10']])), 'lines.0.quantity', 'min');
    expectCode(receiptWrite('POST', '', receiptBody($this->supplier, [[$this->frame, 1, '1.23456']])), 'lines.0.unit_cost', 'decimal');

    $unknown = $body;
    $unknown['lines'][0]['variant_id'] = str_repeat('0', 26);
    expectCode(receiptWrite('POST', '', $unknown), 'lines.0.variant_id', 'exists');

    $tooMany = $body;
    $tooMany['lines'] = array_fill(0, 501, $body['lines'][0]);
    expectCode(receiptWrite('POST', '', $tooMany), 'lines', 'max');

    expect(DB::table('goods_receipts')->count())->toBe(0);
});

it('refuses a draft for an archived supplier', function () {
    $this->supplier->forceFill(['archived_at' => now()])->save();

    expectCode(receiptWrite('POST', '', receiptBody($this->supplier, [[$this->frame, 1, '10']])), 'supplier_id', 'supplier_archived');
});

it('lets only purchases.manage write, and only in its own branch', function () {
    $id = draftReceipt($this->supplier, [[$this->frame, 1, '10']]);
    $other = Branch::factory()->create(['code' => 'NASR']);

    $this->actingAs(receiptClerk(['suppliers.view']), 'sanctum');
    receiptWrite('POST', '', receiptBody($this->supplier, [[$this->frame, 1, '10']]))->assertForbidden();
    receiptWrite('POST', "/{$id}/post")->assertForbidden();

    $clerk = receiptClerk();
    $clerk->branches()->attach($other->id);
    $this->actingAs($clerk, 'sanctum');
    $this->withHeader('X-Branch-Id', $other->id)->postJson($this->tenantUrl("/api/receipts/{$id}/post"))->assertNotFound();
    $this->withHeader('X-Branch-Id', $other->id)->deleteJson($this->tenantUrl("/api/receipts/{$id}"))->assertNotFound();
});
