<?php

declare(strict_types=1);

namespace App\Modules\Customers\Policies;

use App\Modules\Auth\Models\User;
use App\Modules\Customers\Models\Customer;

/** Customers belong to the whole shop: whoever may see or manage them does so in every branch. */
final class CustomerPolicy
{
    /** Also searching, looking up and exporting. */
    public function viewAny(User $user): bool
    {
        return $user->hasPermission('customers.view');
    }

    public function view(User $user, Customer $customer): bool
    {
        return $user->hasPermission('customers.view');
    }

    public function create(User $user): bool
    {
        return $user->hasPermission('customers.manage');
    }

    public function update(User $user, Customer $customer): bool
    {
        return $user->hasPermission('customers.manage');
    }

    /** Also restoring. */
    public function archive(User $user, Customer $customer): bool
    {
        return $user->hasPermission('customers.manage');
    }
}
