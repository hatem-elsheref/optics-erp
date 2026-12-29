<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Data;

use App\Modules\Suppliers\Models\SupplierLedgerEntry;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

/** A page of a supplier's statement and the balances around it, read from one snapshot. */
final readonly class StatementPage
{
    /** @param  LengthAwarePaginator<int, SupplierLedgerEntry>  $lines */
    public function __construct(
        public Statement $balances,
        public LengthAwarePaginator $lines,
    ) {}
}
