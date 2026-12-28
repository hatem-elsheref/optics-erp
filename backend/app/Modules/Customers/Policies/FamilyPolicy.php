<?php

declare(strict_types=1);

namespace App\Modules\Customers\Policies;

use App\Modules\Auth\Models\User;
use App\Modules\Customers\Models\Family;

/** Families are managed by whoever manages customers. */
final class FamilyPolicy
{
    /** Also taking members out. */
    public function update(User $user, Family $family): bool
    {
        return $user->hasPermission('customers.manage');
    }
}
