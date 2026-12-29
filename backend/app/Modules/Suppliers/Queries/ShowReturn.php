<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Queries;

use App\Modules\Suppliers\Models\SupplierReturn;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One return with its lines, from any branch (spec §15.1). */
final class ShowReturn
{
    public function handle(string $id): SupplierReturn
    {
        return SupplierReturn::query()->acrossBranches()
            ->with(['supplier:id,code,name', 'branch:id,name,code', 'user:id,name', 'lines.variant.product',
                'receipt' => fn (BelongsTo $q) => $q->acrossBranches()->select(['id', 'number'])])
            ->findOrFail($id);
    }
}
