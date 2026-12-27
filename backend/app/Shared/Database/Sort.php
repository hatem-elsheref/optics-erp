<?php

declare(strict_types=1);

namespace App\Shared\Database;

/** A list's `?sort=`: a column, descending when written with a leading "-". The request says which are allowed. */
final readonly class Sort
{
    /** @param 'asc'|'desc' $direction */
    private function __construct(public string $column, public string $direction) {}

    public static function parse(string $sort): self
    {
        return str_starts_with($sort, '-') ? new self(substr($sort, 1), 'desc') : new self($sort, 'asc');
    }

    /**
     * The values `?sort=` accepts for these columns.
     *
     * @return list<string>
     */
    public static function options(string ...$columns): array
    {
        return array_values(array_merge($columns, array_map(fn (string $column): string => '-'.$column, $columns)));
    }
}
