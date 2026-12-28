<?php

declare(strict_types=1);

namespace App\Modules\Customers\Queries;

use App\Modules\Customers\Models\Customer;

/** A customer with what their page shows: the family with its members, and the branch they were created in. */
final class ShowCustomer
{
    public function handle(Customer $customer): Customer
    {
        return $customer->load([
            'family.holder',
            'family.members' => fn ($query) => $query->orderBy('created_at')->orderBy('id'),
            'createdBranch:id,name',
        ]);
    }
}
