<?php

declare(strict_types=1);

namespace App\Modules\Sales\Data;

use App\Modules\Sales\Models\CustomerLedgerEntry;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

/** A page of a customer's statement and what was owed before and at the end of its range, read from one snapshot. */
final readonly class CustomerStatementPage
{
    /** @param  LengthAwarePaginator<int, CustomerLedgerEntry>  $lines */
    public function __construct(
        public string $opening,
        public string $closing,
        public LengthAwarePaginator $lines,
    ) {}
}
