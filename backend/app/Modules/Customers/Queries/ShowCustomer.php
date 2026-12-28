<?php

declare(strict_types=1);

namespace App\Modules\Customers\Queries;

use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Queries\LatestPrescription;

/**
 * A customer with what their page shows: the family with its members, the branch they were created in, and their latest
 * prescription with its lines (the `latestPrescription` relation, null without one).
 */
final class ShowCustomer
{
    public function __construct(private readonly LatestPrescription $latest) {}

    public function handle(Customer $customer): Customer
    {
        $customer->load([
            'family.holder',
            'family.members' => fn ($query) => $query->orderBy('created_at')->orderBy('id'),
            'createdBranch:id,name',
        ]);

        return $customer->setRelation('latestPrescription', $this->latest->for($customer)?->load('lines'));
    }
}
