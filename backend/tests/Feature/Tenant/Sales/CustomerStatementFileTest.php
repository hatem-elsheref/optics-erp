<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Customers\Models\Customer;
use App\Shared\Http\CsvDownload;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create();
    $this->clerk = salesClerk(['customers.view']);
    $this->actingAs($this->clerk, 'sanctum');
    $this->customer = Customer::factory()->create();
});

/**
 * `$count` entries of 1.00 a minute apart, oldest first, ending one minute before 1 March 2027 (10,000 of them reach back
 * about a week, so many share a date), and 5.00 on 1 January 2026 (before any `from` used here).
 */
function manyCustomerEntries(int $count): void
{
    $row = fn (string $amount, string $on): array => ['id' => strtolower((string) Str::ulid()), 'customer_id' => test()->customer->id,
        'type' => 'invoice', 'amount' => $amount, 'balance_after' => '0', 'source_type' => 'test',
        'source_id' => str_repeat('1', 26), 'occurred_on' => $on, 'created_at' => now()];
    $rows = [$row('5.00', '2026-01-01')];

    for ($n = 0; $n < $count; $n++) {
        $rows[] = $row('1.00', CarbonImmutable::parse('2027-03-01')->subMinutes($count - $n)->toDateString());
    }

    foreach (array_chunk($rows, 2000) as $chunk) {
        DB::table('customer_ledger')->insert($chunk);
    }
}

/** @return list<list<string>> data rows, the header left out */
function customerStatementFile(string $query, string $locale = 'ar'): array
{
    test()->clerk->forceFill(['locale' => $locale])->save();
    $content = test()->get(test()->tenantUrl('/api/customers/'.test()->customer->id.'/statement/export'.$query))
        ->assertOk()->streamedContent();
    $lines = explode("\n", trim(substr($content, 3)));

    return array_map(fn (string $line): array => str_getcsv($line, escape: ''), array_slice($lines, 1));
}

it('holds at most the limit of rows, the brought-forward line among them, then says it was cut short', function (
    string $locale,
    string $marker,
) {
    manyCustomerEntries(CsvDownload::MAX_ROWS);

    $rows = customerStatementFile('?from=2026-06-01', $locale);

    expect($rows)->toHaveCount(CsvDownload::MAX_ROWS + 1)
        ->and($rows[0][6])->toBe('5.00')
        ->and($rows[CsvDownload::MAX_ROWS - 1][6])->toBe(number_format(5 + CsvDownload::MAX_ROWS - 1, 2, '.', ''))
        ->and($rows[CsvDownload::MAX_ROWS])->toBe(['', $marker, '', '', '', '', '']);
})->with([
    'arabic' => ['ar', 'الكشف مقطوع — حدّد فترة أقصر'],
    'english' => ['en', 'Statement cut short — choose a shorter period'],
]);

it('says nothing more when every row fits', function () {
    manyCustomerEntries(CsvDownload::MAX_ROWS - 1);

    $whole = customerStatementFile('');

    expect($whole)->toHaveCount(CsvDownload::MAX_ROWS)
        ->and(end($whole)[6])->toBe(number_format(5 + CsvDownload::MAX_ROWS - 1, 2, '.', ''));
});
