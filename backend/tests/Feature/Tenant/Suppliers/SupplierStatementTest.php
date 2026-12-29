<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Suppliers\Models\Supplier;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI', 'name' => 'المعادي']);
    $this->other = Branch::factory()->create(['code' => 'NASR', 'name' => 'مدينة نصر']);
    $this->clerk = receiptClerk(['suppliers.view', 'suppliers.manage', 'purchases.manage', 'supplier_payments.create', 'products.view']);
    $this->clerk->branches()->attach($this->other->id);
    $this->actingAs($this->clerk, 'sanctum');
    $this->supplier = Supplier::factory()->create(['name' => 'النور']);
    $this->a = shelfVariant('V-1');
});

function statement(string $query = '', string $path = ''): TestResponse
{
    return test()->getJson(test()->tenantUrl('/api/suppliers/'.test()->supplier->id.'/statement'.$path.$query));
}

/** @return list<list<string>> */
function statementCsv(string $query = ''): array
{
    $content = statement($query, '/export')->assertOk()->streamedContent();
    expect(substr($content, 0, 3))->toBe("\xEF\xBB\xBF");

    return array_map(
        fn (string $line): array => str_getcsv($line, escape: ''),
        explode("\n", trim(substr($content, 3))),
    );
}

/** An opening balance, a receipt, a return of it and a payment, all on 10 March: 100 + 50 − 10 − 30 = 110. */
function sameDayDealings(): void
{
    test()->withHeader('X-Branch-Id', test()->branch->id)
        ->postJson(
            test()->tenantUrl('/api/suppliers/'.test()->supplier->id.'/opening-balance'),
            ['amount' => '100', 'occurred_on' => '2027-03-10'],
        )
        ->assertSuccessful();
    $receipt = postedReceipt(test()->supplier, [[test()->a, 5, '10']]);
    returnWrite(returnBody(test()->supplier, [[test()->a, 1]], ['goods_receipt_id' => $receipt]))->assertCreated();
    paymentWrite('POST', '', paymentBody(test()->supplier, '30'))->assertCreated();
}

it('runs a balance over same-day entries in the order they were saved, naming each document', function () {
    sameDayDealings();

    $response = statement()->assertOk()->assertJsonPath('meta.total', 4)
        ->assertJsonPath('meta.opening_balance', '0.00')->assertJsonPath('meta.closing_balance', '110.00');
    $rows = $response->json('data');
    $saved = DB::table('supplier_ledger')->orderBy('created_at')->orderBy('id')->pluck('balance_after')->all();

    expect(array_column($rows, 'type'))->toBe(['opening', 'receipt', 'return', 'payment'])
        ->and(array_column($rows, 'number'))->toBe([null, 'GRN-MAADI-2027-000001', 'SR-MAADI-2027-000001', 'SP-MAADI-2027-000001'])
        ->and(array_column($rows, 'credit'))->toBe(['100.00', '50.00', null, null])
        ->and(array_column($rows, 'debit'))->toBe([null, null, '10.00', '30.00'])
        ->and(array_column($rows, 'balance'))->toBe(['100.00', '150.00', '140.00', '110.00'])
        ->and(array_column($rows, 'balance'))->toBe($saved)
        ->and($rows[0]['branch'])->toBeNull()
        ->and($rows[1]['branch'])->toBe(['id' => $this->branch->id, 'name' => 'المعادي', 'code' => 'MAADI'])
        ->and($rows[1]['date'])->toBe('2027-03-10')
        ->and($rows[1]['source']['type'])->toBe('goods_receipt')
        ->and($this->supplier->refresh()->balance)->toBe('110.00');
});

it('names voided documents by their own number', function () {
    $receipt = postedReceipt($this->supplier, [[$this->a, 1, '20']]);
    $payment = paymentWrite('POST', '', paymentBody($this->supplier, '5'))->assertCreated()->json('data.id');
    paymentWrite('POST', "/{$payment}/void", ['reason' => 'x'])->assertOk();
    receiptWrite('POST', "/{$receipt}/void", ['reason' => 'x'])->assertOk();

    $rows = statement()->json('data');
    expect(array_column($rows, 'type'))->toBe(['receipt', 'payment', 'payment_void', 'receipt_void'])
        ->and(array_column($rows, 'number'))->toBe([
            'GRN-MAADI-2027-000001', 'SP-MAADI-2027-000001', 'SP-MAADI-2027-000001', 'GRN-MAADI-2027-000001',
        ])
        ->and(array_column($rows, 'balance'))->toBe(['20.00', '15.00', '20.00', '0.00']);
});

it('orders by date and opens with what was owed before from; to closes at that day', function () {
    postEntries($this->supplier, ['2027-03-01' => '500.00', '2027-01-05' => '100.00', '2027-02-01' => '-40.00']);

    expect(array_column(statement()->json('data'), 'balance'))->toBe(['100.00', '60.00', '560.00']);

    $from = statement('?from=2027-02-01')->assertOk()->assertJsonPath('meta.opening_balance', '100.00')
        ->assertJsonPath('meta.closing_balance', '560.00');
    expect(array_column($from->json('data'), 'balance'))->toBe(['60.00', '560.00']);

    statement('?from=2027-02-01&to=2027-02-28')->assertJsonPath('meta.opening_balance', '100.00')
        ->assertJsonPath('meta.closing_balance', '60.00')->assertJsonPath('meta.total', 1);
    statement('?from=2027-03-05')->assertJsonPath('meta.opening_balance', '560.00')
        ->assertJsonPath('meta.closing_balance', '560.00')->assertJsonPath('data', []);
    expect($this->supplier->refresh()->balance)->toBe('560.00');

    expectCode(statement('?from=03-2027'), 'from', 'date_format');
});

it('carries the running balance across pages', function () {
    postEntries($this->supplier, collect(range(1, 12))->mapWithKeys(
        fn (int $day): array => [sprintf('2027-01-%02d', $day) => '10.00'],
    )->all());

    $second = statement('?per_page=10&page=2&from=2027-01-02')->assertOk()->assertJsonPath('meta.total', 11);
    expect(array_column($second->json('data'), 'balance'))->toBe(['120.00']);
});

it('shows every branch with suppliers.view alone, money included; others are refused', function () {
    $main = $this->branch;
    $this->branch = $this->other;
    postedReceipt($this->supplier, [[$this->a, 1, '25']]);
    $this->branch = $main;

    $this->actingAs(supplierClerk(['suppliers.view']), 'sanctum');
    statement()->assertOk()->assertJsonPath('data.0.branch.code', 'NASR')->assertJsonPath('data.0.credit', '25.00')
        ->assertJsonPath('data.0.number', 'GRN-NASR-2027-000001');

    $this->actingAs(supplierClerk(['purchases.manage', 'costs.view']), 'sanctum');
    statement()->assertForbidden();
    statement('', '/export')->assertForbidden();
});

it('reads the statement in a fixed number of queries', function () {
    sameDayDealings();
    DB::connection('tenant')->enableQueryLog();
    DB::connection('tenant')->flushQueryLog();
    statement()->assertOk();
    $few = count(DB::connection('tenant')->getQueryLog());

    foreach (range(1, 3) as $i) {
        postedReceipt($this->supplier, [[$this->a, 1, (string) $i]]);
        paymentWrite('POST', '', paymentBody($this->supplier, '1'))->assertCreated();
    }

    DB::connection('tenant')->flushQueryLog();
    statement()->assertOk()->assertJsonPath('meta.total', 10);

    expect(count(DB::connection('tenant')->getQueryLog()))->toBe($few)->and($few)->toBeLessThanOrEqual(12);
});

it('exports it with headers and types in the reader\'s language, the opening line first', function (
    string $locale,
    array $headers,
    string $forward,
    string $receipt,
) {
    sameDayDealings();
    postEntries($this->supplier, ['2027-01-01' => '7.00']);
    $this->clerk->forceFill(['locale' => $locale])->save();

    $rows = statementCsv('?from=2027-03-01');

    expect($rows[0])->toBe($headers)
        ->and($rows[1])->toBe(['2027-03-01', $forward, '', '', '', '', '7.00'])
        ->and($rows)->toHaveCount(6)
        ->and($rows[3][1])->toBe($receipt)
        ->and($rows[3][2])->toBe('GRN-MAADI-2027-000001')
        ->and($rows[3][5])->toBe('50.00')
        ->and($rows[5][6])->toBe('117.00');
})->with([
    'arabic' => ['ar', ['التاريخ', 'النوع', 'رقم المستند', 'الفرع', 'مدين', 'دائن', 'الرصيد'], 'رصيد سابق', 'إذن استلام'],
    'english' => ['en', ['Date', 'Type', 'Document', 'Branch', 'Debit', 'Credit', 'Balance'], 'Balance brought forward', 'Goods receipt'],
]);

it('keeps a credit balance a number in the file', function () {
    postEntries($this->supplier, ['2027-01-01' => '-12.50']);

    expect(statementCsv()[1][6])->toBe('-12.50');
});
