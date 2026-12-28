<?php

declare(strict_types=1);

namespace App\Modules\Customers\Actions;

use App\Modules\Customers\Models\Customer;
use App\Shared\Http\ApiError;

/**
 * Someone the shop can reach: a customer has a phone of their own, unless they are in a family whose holder has one.
 * A holder always needs their own.
 */
final class GuardContactPhone
{
    public function handle(Customer $customer): void
    {
        if ($customer->mobile !== null) {
            return;
        }

        $family = $customer->family;
        $holder = $family?->holder;

        if ($family === null || $holder === null || $holder->id === $customer->id || $holder->mobile === null) {
            ApiError::make('mobile', 'contact_required');
        }
    }
}
