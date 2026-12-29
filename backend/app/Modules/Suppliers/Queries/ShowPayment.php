<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Queries;

use App\Modules\Suppliers\Models\SupplierPayment;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One payment with its allocations, from any branch (spec §15.1). Writes find payments of the current branch only. */
final class ShowPayment
{
    public function handle(string $id): SupplierPayment
    {
        return SupplierPayment::query()->acrossBranches()
            ->with(['supplier:id,code,name', 'branch:id,name,code', 'user:id,name', 'voider:id,name'])
            ->with(['allocations' => fn ($q) => $q->orderBy('created_at')->orderBy('id'),
                'allocations.receipt' => fn (BelongsTo $q) => $q->acrossBranches()->select(['id', 'number', 'received_on', 'branch_id'])])
            ->withSum('allocations as allocated', 'amount')
            ->findOrFail($id);
    }
}
