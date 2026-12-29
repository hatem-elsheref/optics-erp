<?php

declare(strict_types=1);

namespace App\Modules\Stock\Policies;

use App\Modules\Auth\Models\User;

/**
 * Stock levels, movements and adjustments. Which branches a person reads is the Queries' bound; what they may do with
 * stock is here. Costs are in an answer only with `viewCosts`.
 */
final class StockPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasPermission('products.view');
    }

    /** Adjusting. */
    public function create(User $user): bool
    {
        return $user->hasPermission('stock.adjust');
    }

    /** The shelf and the reorder point of the branch. */
    public function update(User $user): bool
    {
        return $user->hasPermission('stock.adjust');
    }

    public function viewCosts(User $user): bool
    {
        return $user->hasPermission('costs.view');
    }
}
