<?php

declare(strict_types=1);

use App\Modules\Branches\Models\Branch;
use App\Modules\Suppliers\Models\Supplier;
use App\Shared\Http\CsvDownload;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2027-03-10 10:00:00', 'UTC'));
    $this->branch = Branch::factory()->create();
    $this->clerk = supplierClerk(['suppliers.view']);
    $this->actingAs($this->clerk, 'sanctum');
    $this->supplier = Supplier::factory()->create();
});

/** `$count` entries of 1.00, one a day backwards from 1 March, and one on 1 January 2026 (before any `from` used here). */
function manyEntries(int $count): void
{
    $rows = [['id' => strtolower((string) Str::ulid()), 'supplier_id' => test()->supplier->id, 'type' => 'receipt', 'amount' => '5.00',
        'balance_after' => '0', 'source_type' => 'test', 'source_id' => str_repeat('1', 26), 'occurred_on' => '2026-01-01',
        'created_at' => now()]];

    for ($n = 0; $n < $count; $n++) {
        $rows[] = ['id' => strtolower((string) Str::ulid()), 'supplier_id' => test()->supplier->id, 'type' => 'receipt',
            'amount' => '1.00', 'balance_after' => '0', 'source_type' => 'test', 'source_id' => str_repeat('1', 26),
            'occurred_on' => CarbonImmutable::parse('2027-03-01')->subMinutes($count - $n)->toDateString(), 'created_at' => now()];
    }

    foreach (array_chunk($rows, 2000) as $chunk) {
        DB::table('supplier_ledger')->insert($chunk);
    }
}

/** @return list<list<string>> data rows, the header left out */
function statementFile(string $query, string $locale = 'ar'): array
{
    test()->clerk->forceFill(['locale' => $locale])->save();
    $content = test()->get(test()->tenantUrl('/api/suppliers/'.test()->supplier->id.'/statement/export'.$query))
        ->assertOk()->streamedContent();
    $lines = explode("\n", trim(substr($content, 3)));

    return array_map(fn (string $line): array => str_getcsv($line, escape: ''), array_slice($lines, 1));
}

it('holds at most the limit of rows, the brought-forward line among them, then says it was cut short', function (
    string $locale,
    string $marker,
) {
    manyEntries(CsvDownload::MAX_ROWS);

    $rows = statementFile('?from=2026-06-01', $locale);

    expect($rows)->toHaveCount(CsvDownload::MAX_ROWS + 1)
        ->and($rows[0][6])->toBe('5.00')
        ->and($rows[CsvDownload::MAX_ROWS - 1][6])->toBe(number_format(5 + CsvDownload::MAX_ROWS - 1, 2, '.', ''))
        ->and($rows[CsvDownload::MAX_ROWS])->toBe(['', $marker, '', '', '', '', '']);
})->with([
    'arabic' => ['ar', 'الكشف مقطوع — حدّد فترة أقصر'],
    'english' => ['en', 'Statement cut short — choose a shorter period'],
]);

it('says nothing more when every row fits, and a file without a brought-forward line holds the limit itself', function () {
    manyEntries(CsvDownload::MAX_ROWS - 1);

    $fits = statementFile('?from=2026-06-01');
    $whole = statementFile('');

    expect($fits)->toHaveCount(CsvDownload::MAX_ROWS)
        ->and(end($fits)[1])->not->toBe('الكشف مقطوع — حدّد فترة أقصر')
        ->and($whole)->toHaveCount(CsvDownload::MAX_ROWS)
        ->and(end($whole)[6])->toBe(number_format(5 + CsvDownload::MAX_ROWS - 1, 2, '.', ''));

    manyEntries(1);
    $over = statementFile('');

    expect($over)->toHaveCount(CsvDownload::MAX_ROWS + 1)
        ->and(end($over)[1])->toBe('الكشف مقطوع — حدّد فترة أقصر');
});
