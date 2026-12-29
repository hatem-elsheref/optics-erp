<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Resources;

use App\Modules\Suppliers\Models\SupplierLedgerEntry;

/** A supplier statement as CSV columns, worded in one language. */
final readonly class StatementCsv
{
    private const COLUMNS = ['date', 'type', 'number', 'branch', 'debit', 'credit', 'balance'];

    public function __construct(private string $locale) {}

    /** @return list<string> */
    public function headers(): array
    {
        return array_map(fn (string $column): string => $this->word($column), self::COLUMNS);
    }

    /** @return list<string|null> what was owed before the range began */
    public function broughtForward(string $on, string $balance): array
    {
        return [$on, $this->word('brought_forward'), null, null, null, null, $balance];
    }

    /** @return list<string|null> the last line of a file that holds less than the range */
    public function cutShort(): array
    {
        return [null, $this->word('cut_short'), null, null, null, null, null];
    }

    /** @return list<string|null> */
    public function row(SupplierLedgerEntry $entry): array
    {
        $sides = StatementLineResource::sides($entry->amount);

        return [
            $entry->occurred_on->toDateString(),
            $this->word('types.'.$entry->type->value),
            $entry->getAttribute('number'),
            $entry->branch?->name,
            $sides['debit'],
            $sides['credit'],
            (string) $entry->getAttribute('balance'),
        ];
    }

    private function word(string $key): string
    {
        return (string) trans('export.statement.'.$key, locale: $this->locale);
    }
}
