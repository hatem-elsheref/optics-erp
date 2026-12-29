<?php

declare(strict_types=1);

namespace App\Shared\Http;

use Carbon\CarbonImmutable;
use Closure;
use Generator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * A list as a CSV file: UTF-8 with a BOM, so Excel shows Arabic, streamed, and at most MAX_ROWS rows of it. Text that
 * a spreadsheet would run as a formula, or turn into a number (+20…), is led by a tab so it stays text (a plain negative
 * decimal stays a number).
 */
final class CsvDownload
{
    public const MAX_ROWS = 10_000;

    private const BOM = "\xEF\xBB\xBF";

    /** Whose clock the file's dates and name are on. */
    private const TIMEZONE = 'Africa/Cairo';

    /**
     * @template TModel of Model
     *
     * @param  list<string>  $headers
     * @param  Builder<TModel>  $query  filtered and ordered
     * @param  Closure(TModel): list<string|int|null>  $row
     */
    public static function of(string $name, array $headers, Builder $query, Closure $row): StreamedResponse
    {
        return self::stream($name, $headers, function () use ($query, $row): Generator {
            foreach ($query->limit(self::MAX_ROWS)->lazy(500) as $model) {
                yield $row($model);
            }
        });
    }

    /**
     * Rows already read, for a file whose rows must all come from one snapshot. The caller keeps to MAX_ROWS.
     *
     * @param  list<string>  $headers
     * @param  list<list<string|int|null>>  $rows
     */
    public static function rows(string $name, array $headers, array $rows): StreamedResponse
    {
        return self::stream($name, $headers, fn (): array => $rows);
    }

    /**
     * @param  list<string>  $headers
     * @param  Closure(): iterable<list<string|int|null>>  $rows  read while the file is sent
     */
    private static function stream(string $name, array $headers, Closure $rows): StreamedResponse
    {
        $filename = $name.'-'.CarbonImmutable::now(self::TIMEZONE)->format('Y-m-d').'.csv';

        return response()->streamDownload(function () use ($headers, $rows): void {
            $out = fopen('php://output', 'w');
            fwrite($out, self::BOM);
            self::write($out, $headers);

            foreach ($rows() as $cells) {
                self::write($out, $cells);
            }

            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public static function time(?CarbonImmutable $at): ?string
    {
        return $at?->setTimezone(self::TIMEZONE)->format('Y-m-d H:i:s');
    }

    /**
     * @param  resource  $out
     * @param  list<string|int|null>  $cells
     */
    private static function write($out, array $cells): void
    {
        $safe = array_map(
            fn (string|int|null $cell) => is_string($cell) && self::isUnsafe($cell) ? "\t".$cell : $cell,
            $cells,
        );

        fputcsv($out, $safe, escape: '');
    }

    /** A negative decimal (a credit balance) is left a number: it runs nothing and must still add up. */
    private static function isUnsafe(string $cell): bool
    {
        return preg_match('/^[=+\-@\t\r]/', $cell) === 1 && preg_match('/^-\d+(\.\d+)?$/D', $cell) !== 1;
    }
}
