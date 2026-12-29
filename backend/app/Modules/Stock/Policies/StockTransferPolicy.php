<?php

declare(strict_types=1);

namespace App\Modules\Stock\Policies;

use App\Modules\Auth\Models\User;

/**
 * Transfers between branches. Which transfers a person reads (those of their branches) is the Queries' bound; which
 * step they may take is the branch they work in (the source sends and cancels, the destination receives).
 */
final class StockTransferPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasPermission('products.view') || $user->hasPermission('stock.transfer');
    }

    /** Sending, receiving and cancelling. */
    public function create(User $user): bool
    {
        return $user->hasPermission('stock.transfer');
    }
}
