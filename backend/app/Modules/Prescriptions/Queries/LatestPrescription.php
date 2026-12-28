<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Queries;

use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Models\Prescription;

/**
 * A customer's latest prescription (spec §15): the greatest exam date, ties by the later recording, leaving out those
 * a correction replaced. An older one entered later never takes its place. It drives the recall date, the last exam
 * and the latest card.
 */
final class LatestPrescription
{
    public function for(Customer $customer): ?Prescription
    {
        return Prescription::query()
            ->where('customer_id', $customer->id)
            ->standing()
            ->orderByDesc('examined_on')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->first();
    }
}
