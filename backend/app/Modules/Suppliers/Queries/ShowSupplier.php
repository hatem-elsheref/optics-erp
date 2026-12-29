<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Queries;

use App\Modules\Suppliers\Models\Supplier;

/** A supplier with what its page shows beside its own fields: the date of its latest ledger entry. */
final class ShowSupplier
{
    public function handle(Supplier $supplier): Supplier
    {
        return Supplier::query()->select('suppliers.*')->withLastActivity()->findOrFail($supplier->id);
    }
}
