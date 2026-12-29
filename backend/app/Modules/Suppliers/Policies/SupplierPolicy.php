<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Policies;

use App\Modules\Auth\Models\User;
use App\Modules\Suppliers\Models\Supplier;

/**
 * Suppliers belong to the whole shop (spec §15.1): whoever may see them sees every branch's dealings with them, balances
 * included (money owed, not cost). Writes are made from the person's branch (`X-Branch-Id`).
 */
final class SupplierPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasPermission('suppliers.view');
    }

    public function view(User $user, Supplier $supplier): bool
    {
        return $user->hasPermission('suppliers.view');
    }

    public function create(User $user): bool
    {
        return $user->hasPermission('suppliers.manage');
    }

    /** Also archiving, restoring and the opening balance. */
    public function update(User $user, Supplier $supplier): bool
    {
        return $user->hasPermission('suppliers.manage');
    }
}
