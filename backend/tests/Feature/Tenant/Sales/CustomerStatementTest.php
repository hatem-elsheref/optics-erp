<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Customers\Models\Customer;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create(['code' => 'MAADI', 'name' => 'المعادي']);
    $this->clerk = salesClerk();
    $this->actingAs($this->clerk, 'sanctum');
    $this->customer = Customer::factory()->create(['code' => 'C-2027-000042']);
});

function customerStatement(string $query = '', string $path = '/statement'): TestResponse
{
    return test()->getJson(test()->tenantUrl('/api/customers/'.test()->customer->id.$path.$query));
}

/** @return list<list<string>> every line, the header first */
function customerStatementCsv(string $query = ''): array
{
    $response = customerStatement($query, '/statement/export')->assertOk();
    $content = $response->streamedContent();
    expect(substr($content, 0, 3))->toBe("\xEF\xBB\xBF");

    return array_map(
        fn (string $line): array => str_getcsv($line, escape: ''),
        explode("\n", trim(substr($content, 3))),
    );
}

it('runs a balance from the opening through same-day entries in the order they were saved', function () {
    customerAccountWrite('POST', '/'.$this->customer->id.'/opening-balance', ['amount' => '350.00', 'occurred_on' => '2026-12-01'])
        ->assertOk();
    postCustomerEntries($this->customer, ['2027-03-10' => '200.00'], $this->branch->id);
    postCustomerEntries($this->customer, ['2027-03-10' => '-500.00'], $this->branch->id);

    $response = customerStatement()->assertOk()->assertJsonPath('meta.total', 3)
        ->assertJsonPath('meta.opening_balance', '0.00')->assertJsonPath('meta.closing_balance', '50.00');
    $rows = $response->json('data');

    expect(array_column($rows, 'type'))->toBe(['opening', 'invoice', 'payment'])
        ->and(array_column($rows, 'number'))->toBe([null, null, null])
        ->and(array_column($rows, 'debit'))->toBe(['350.00', '200.00', null])
        ->and(array_column($rows, 'credit'))->toBe([null, null, '500.00'])
        ->and(array_column($rows, 'balance'))->toBe(['350.00', '550.00', '50.00'])
        ->and($rows[0]['branch'])->toBeNull()
        ->and($rows[0]['source'])->toBe(['type' => 'customer', 'id' => $this->customer->id])
        ->and($rows[1]['branch'])->toBe(['id' => $this->branch->id, 'name' => 'المعادي', 'code' => 'MAADI'])
        ->and($rows[1]['date'])->toBe('2027-03-10')
        ->and($this->customer->refresh()->balance)->toBe('50.00');
    expectCustomerLedgerConsistent();
});

it('orders by date and opens with what was owed before from; to closes at that day', function () {
    postCustomerEntries($this->customer, ['2027-03-01' => '500.00', '2027-01-05' => '100.00', '2027-02-01' => '-40.00']);

    expect(array_column(customerStatement()->json('data'), 'balance'))->toBe(['100.00', '60.00', '560.00']);

    $from = customerStatement('?from=2027-02-01')->assertOk()->assertJsonPath('meta.opening_balance', '100.00')
        ->assertJsonPath('meta.closing_balance', '560.00');
    expect(array_column($from->json('data'), 'balance'))->toBe(['60.00', '560.00']);

    customerStatement('?from=2027-02-01&to=2027-02-28')->assertJsonPath('meta.opening_balance', '100.00')
        ->assertJsonPath('meta.closing_balance', '60.00')->assertJsonPath('meta.total', 1);
    customerStatement('?from=2027-03-05')->assertJsonPath('meta.opening_balance', '560.00')
        ->assertJsonPath('meta.closing_balance', '560.00')->assertJsonPath('data', []);

    expectCode(customerStatement('?from=03-2027'), 'from', 'date_format');
    expectCustomerLedgerConsistent();
});

it('carries the running balance across pages', function () {
    postCustomerEntries($this->customer, collect(range(1, 12))->mapWithKeys(
        fn (int $day): array => [sprintf('2027-01-%02d', $day) => '10.00'],
    )->all());

    $second = customerStatement('?per_page=10&page=2&from=2027-01-02')->assertOk()->assertJsonPath('meta.total', 11)
        ->assertJsonPath('meta.current_page', 2);
    expect(array_column($second->json('data'), 'balance'))->toBe(['120.00']);
});

it('needs customers.view', function () {
    $this->actingAs(salesClerk(['customers.view']), 'sanctum');
    customerStatement()->assertOk();

    $this->actingAs(salesClerk(['suppliers.view', 'cash.operate']), 'sanctum');
    customerStatement()->assertForbidden();
    customerStatement('', '/statement/export')->assertForbidden();
});

it('reads the statement in a fixed number of queries', function () {
    postCustomerEntries($this->customer, ['2027-01-01' => '100.00', '2027-02-01' => '-20.00'], $this->branch->id);
    // The first request of a test reads what signing in caches; count from the second.
    customerStatement()->assertOk();
    DB::connection('tenant')->enableQueryLog();
    DB::connection('tenant')->flushQueryLog();
    customerStatement('?from=2027-01-15')->assertOk();
    $few = count(DB::connection('tenant')->getQueryLog());

    postCustomerEntries($this->customer, collect(range(1, 8))->mapWithKeys(
        fn (int $day): array => [sprintf('2027-03-%02d', $day) => $day % 2 === 0 ? '-5.00' : '7.00'],
    )->all(), $this->branch->id);

    DB::connection('tenant')->flushQueryLog();
    customerStatement('?from=2027-01-15')->assertOk()->assertJsonPath('meta.total', 9);
    $queries = array_column(DB::connection('tenant')->getQueryLog(), 'query');

    // The customer (route, then the balance in the statement's snapshot), the opening, the count, the page, its branches.
    expect(count($queries))->toBe($few)->and($few)->toBe(6);
});

it('exports the statement in a fixed number of queries', function () {
    postCustomerEntries($this->customer, ['2027-01-01' => '100.00', '2027-02-01' => '-20.00'], $this->branch->id);
    customerStatementCsv('?from=2027-01-15');
    DB::connection('tenant')->enableQueryLog();
    DB::connection('tenant')->flushQueryLog();
    customerStatementCsv('?from=2027-01-15');
    $few = count(DB::connection('tenant')->getQueryLog());

    postCustomerEntries($this->customer, collect(range(1, 8))->mapWithKeys(
        fn (int $day): array => [sprintf('2027-03-%02d', $day) => '7.00'],
    )->all(), $this->branch->id);

    DB::connection('tenant')->flushQueryLog();
    expect(customerStatementCsv('?from=2027-01-15'))->toHaveCount(11);

    // The customer (route), the opening, the lines, their branches.
    expect(count(DB::connection('tenant')->getQueryLog()))->toBe($few)->and($few)->toBe(4);
});

it('exports it with headers and types in the reader\'s language, the brought-forward line first', function (
    string $locale,
    array $headers,
    string $forward,
    string $invoice,
) {
    postCustomerEntries($this->customer, ['2027-01-01' => '7.00', '2027-03-02' => '50.00', '2027-03-03' => '-20.00'], $this->branch->id);
    $this->clerk->forceFill(['locale' => $locale])->save();

    $rows = customerStatementCsv('?from=2027-03-01');

    expect($rows[0])->toBe($headers)
        ->and($rows)->toHaveCount(4)
        ->and($rows[1])->toBe(['2027-03-01', $forward, '', '', '', '', '7.00'])
        ->and($rows[2])->toBe(['2027-03-02', $invoice, '', 'المعادي', '50.00', '', '57.00'])
        ->and($rows[3][5])->toBe('20.00')
        ->and($rows[3][6])->toBe('37.00');
})->with([
    'arabic' => ['ar', ['التاريخ', 'النوع', 'رقم المستند', 'الفرع', 'مدين', 'دائن', 'الرصيد'], 'رصيد سابق', 'فاتورة بيع'],
    'english' => ['en', ['Date', 'Type', 'Document', 'Branch', 'Debit', 'Credit', 'Balance'], 'Balance brought forward', 'Sales invoice'],
]);

it('keeps a credit balance a number in the file', function () {
    postCustomerEntries($this->customer, ['2027-01-01' => '-12.50']);

    expect(customerStatementCsv()[1][6])->toBe('-12.50');
});
