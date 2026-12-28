<?php

declare(strict_types=1);

namespace App\Modules\Prescriptions\Actions;

use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Queries\LatestPrescription;

/**
 * Sets the customer's next exam from their latest prescription: its exam date plus its recall months, or none without
 * one. Call it inside the transaction that changed their prescriptions, with the customer row locked.
 */
final class RefreshCustomerRecall
{
    public function __construct(private readonly LatestPrescription $latest) {}

    public function handle(Customer $customer): void
    {
        $latest = $this->latest->for($customer);

        $customer->next_exam_due_on = $latest?->examined_on->addMonthsNoOverflow($latest->recall_months);

        if ($customer->isDirty('next_exam_due_on')) {
            $customer->save();
        }
    }
}
