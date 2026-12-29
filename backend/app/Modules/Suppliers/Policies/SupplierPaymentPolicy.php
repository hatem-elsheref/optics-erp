<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Policies;

use App\Modules\Auth\Models\User;

/**
 * Supplier payments: read as part of a supplier's account (`suppliers.view`, every branch, spec §15.1); recorded and
 * voided with `supplier_payments.create`, from the person's branch.
 */
final class SupplierPaymentPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasPermission('suppliers.view');
    }

    /** Record and void. */
    public function create(User $user): bool
    {
        return $user->hasPermission('supplier_payments.create');
    }
}
