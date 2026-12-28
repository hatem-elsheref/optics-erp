<?php

declare(strict_types=1);

namespace App\Modules\Customers\Resources;

use App\Modules\Customers\Models\Customer;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A row of the customer list. Needs `family` with `members_count`, `createdBranch` and the `last_exam_on` column
 * SearchCustomers selects.
 *
 * @property-read Customer $resource
 */
final class CustomerListResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $customer = $this->resource;

        return [
            'id' => $customer->id,
            'code' => $customer->code,
            'name' => $customer->name,
            'mobile' => $customer->mobile,
            'mobile_verified' => $customer->mobile_verified,
            'family' => $customer->family === null
                ? null
                : ['id' => $customer->family->id, 'size' => (int) $customer->family->getAttribute('members_count')],
            'last_exam_on' => $customer->getAttribute('last_exam_on')?->toDateString(),
            'next_exam_due_on' => $customer->next_exam_due_on?->toDateString(),
            'created_branch' => ['id' => $customer->createdBranch->id, 'name' => $customer->createdBranch->name],
            'archived_at' => $customer->archived_at?->toIso8601String(),
        ];
    }
}
