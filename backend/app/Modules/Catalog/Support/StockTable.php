<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Support;

use Illuminate\Support\Facades\Schema;

/** Whether the shop keeps stock levels yet (`stock_levels`: branch_id, variant_id, quantity, reorder_point). */
class StockTable
{
    public function exists(): bool
    {
        return Schema::hasTable('stock_levels');
    }
}
