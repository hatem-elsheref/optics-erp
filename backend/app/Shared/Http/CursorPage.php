<?php

declare(strict_types=1);

namespace App\Shared\Http;

use DateTimeImmutable;
use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Pagination\Cursor;

/** How every list answers: {data, meta: {per_page, next_cursor, prev_cursor}}. The client sends a cursor back as ?cursor=. */
final class CursorPage
{
    private const DATE = 'Y-m-d H:i:s';

    /**
     * One page of an ordered query, from the request's cursor. Use this instead of cursorPaginate(), which answers
     * a mangled cursor with the first page or a 500.
     *
     * @template TModel of Model
     *
     * @param  Builder<TModel>  $query  ordered by plain columns of its own table
     * @return CursorPaginator<int, TModel>
     */
    public static function of(Builder $query, int $perPage): CursorPaginator
    {
        $keys = array_column($query->getQuery()->orders ?? [], 'column');
        $dates = array_values(array_filter(
            $keys,
            fn (string $key): bool => $query->getModel()->hasCast($key, ['datetime', 'immutable_datetime']),
        ));

        return $query->cursorPaginate($perPage, cursor: self::cursor(request()->input('cursor'), $keys, $dates));
    }

    /**
     * The cursor the client sent, or null when it sent none. Refused unless it has a usable value for every key.
     *
     * @param  list<string>  $keys  the columns the list is ordered by
     * @param  list<string>  $dates  those of them that hold a date and time
     */
    public static function cursor(mixed $raw, array $keys, array $dates): ?Cursor
    {
        if ($raw === null) {
            return null;
        }

        $cursor = is_string($raw) ? Cursor::fromEncoded($raw) : null;
        $values = $cursor?->toArray() ?? [];

        foreach ($keys as $key) {
            $value = $values[$key] ?? null;

            if (! (is_string($value) || is_int($value)) || (in_array($key, $dates, true) && ! self::isDate((string) $value))) {
                ApiError::make('cursor', 'invalid');
            }
        }

        return $cursor ?? ApiError::make('cursor', 'invalid');
    }

    /**
     * @param  CursorPaginator<array-key, mixed>  $page
     * @param  class-string<JsonResource>  $resource
     */
    public static function response(CursorPaginator $page, string $resource): JsonResponse
    {
        return new JsonResponse([
            'data' => $resource::collection($page->items())->resolve(),
            'meta' => [
                'per_page' => $page->perPage(),
                'next_cursor' => $page->nextCursor()?->encode(),
                'prev_cursor' => $page->previousCursor()?->encode(),
            ],
        ]);
    }

    /** The database refuses to compare a date column with anything else. */
    private static function isDate(string $value): bool
    {
        $date = DateTimeImmutable::createFromFormat('!'.self::DATE, $value);

        return $date !== false && $date->format(self::DATE) === $value;
    }
}
