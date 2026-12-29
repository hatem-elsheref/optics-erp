<?php

declare(strict_types=1);

namespace App\Modules\Sales\Queries;

use App\Modules\Sales\Models\CustomerLedgerEntry;
use Illuminate\Database\Eloquent\Collection;

/**
 * Sets each ledger entry's `number` to its document's, from any branch. Invoices, customer payments and returns add one
 * read per kind of document here as they arrive (phase 3a, tasks 4–5), grouped by `source_type` and read with
 * acrossBranches(), as the supplier statement does. An opening balance has no document: null.
 */
final class CustomerStatementNumbers
{
    /** @param  Collection<int, CustomerLedgerEntry>  $entries */
    public function attach(Collection $entries): void
    {
        foreach ($entries as $entry) {
            $entry->setAttribute('number', null);
        }
    }
}
