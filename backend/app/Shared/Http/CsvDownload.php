<?php

declare(strict_types=1);

namespace App\Shared\Http;

use Carbon\CarbonImmutable;
use Closure;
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
     * @param  list<list<string|int|null>>  $lead  rows written before the list's own (a statement's opening line)
     * @param  int  $chunk  rows read at a time
     */
    public static function of(
        string $name,
        array $headers,
        Builder $query,
        Closure $row,
        array $lead = [],
        int $chunk = 500,
    ): StreamedResponse {
        $filename = $name.'-'.CarbonImmutable::now(self::TIMEZONE)->format('Y-m-d').'.csv';

        return response()->streamDownload(function () use ($headers, $query, $row, $lead, $chunk): void {
            $out = fopen('php://output', 'w');
            fwrite($out, self::BOM);
            self::write($out, $headers);

            foreach ($lead as $cells) {
                self::write($out, $cells);
            }

            foreach ($query->limit(self::MAX_ROWS)->lazy($chunk) as $model) {
                self::write($out, $row($model));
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
