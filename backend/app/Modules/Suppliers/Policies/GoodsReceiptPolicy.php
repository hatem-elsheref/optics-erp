<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Policies;

use App\Modules\Auth\Models\User;

/**
 * Goods receipts. Reading them is part of a supplier's account (`suppliers.view`, every branch, spec §15.1); entering
 * and changing them is `purchases.manage`, from the person's branch. Line costs show to whoever enters them or may see
 * costs (`costs.view`); the header's amounts are money owed, shown like the balance.
 */
final class GoodsReceiptPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasPermission('suppliers.view');
    }

    /** Save, delete a draft, post and void. */
    public function manage(User $user): bool
    {
        return $user->hasPermission('purchases.manage');
    }

    public function viewCosts(User $user): bool
    {
        return $user->hasPermission('purchases.manage') || $user->hasPermission('costs.view');
    }
}
