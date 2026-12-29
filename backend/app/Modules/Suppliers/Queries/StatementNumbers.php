<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Queries;

use App\Modules\Suppliers\Models\GoodsReceipt;
use App\Modules\Suppliers\Models\SupplierLedgerEntry;
use App\Modules\Suppliers\Models\SupplierPayment;
use App\Modules\Suppliers\Models\SupplierReturn;
use Illuminate\Database\Eloquent\Collection;

/** Sets each ledger entry's `number` to its document's, from any branch: one read per kind of document present. */
final class StatementNumbers
{
    /** @param  Collection<int, SupplierLedgerEntry>  $entries */
    public function attach(Collection $entries): void
    {
        foreach ($entries->groupBy('source_type') as $type => $group) {
            $documents = match ($type) {
                'goods_receipt' => GoodsReceipt::query()->acrossBranches(),
                'supplier_return' => SupplierReturn::query()->acrossBranches(),
                'supplier_payment' => SupplierPayment::query()->acrossBranches(),
                // An opening balance has no document.
                default => null,
            };
            $numbers = $documents?->whereKey($group->pluck('source_id')->unique()->values()->all())->pluck('number', 'id');

            foreach ($group as $entry) {
                $entry->setAttribute('number', $numbers?->get($entry->source_id));
            }
        }
    }
}
