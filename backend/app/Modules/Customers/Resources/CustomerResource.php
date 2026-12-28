<?php

declare(strict_types=1);

namespace App\Modules\Customers\Resources;

use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Models\Family;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A customer's page. Needs what ShowCustomer loads.
 *
 * @property-read Customer $resource
 */
final class CustomerResource extends JsonResource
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
            'mobile_alt' => $customer->mobile_alt,
            'contact_phone' => $customer->contactPhone(),
            'gender' => $customer->gender?->value,
            'birth_date' => $customer->birth_date?->toDateString(),
            'birth_date_estimated' => $customer->birth_date_estimated,
            'age' => $customer->age(),
            'notes' => $customer->notes,
            'whatsapp_opt_in' => $customer->whatsapp_opt_in,
            'whatsapp_opt_in_at' => $customer->whatsapp_opt_in_at?->toIso8601String(),
            'relationship' => $customer->relationship?->value,
            'family' => $customer->family === null ? null : $this->family($customer->family),
            // Prescriptions are not recorded yet.
            'last_exam_on' => null,
            'latest_prescription' => null,
            'next_exam_due_on' => $customer->next_exam_due_on?->toDateString(),
            'created_branch' => ['id' => $customer->createdBranch->id, 'name' => $customer->createdBranch->name],
            'archived_at' => $customer->archived_at?->toIso8601String(),
            'created_at' => $customer->created_at?->toIso8601String(),
            'updated_at' => $customer->updated_at?->toIso8601String(),
        ];
    }

    /** @return array<string, mixed> */
    private function family(Family $family): array
    {
        return [
            'id' => $family->id,
            'name' => $family->name,
            'holder_id' => $family->holder_customer_id,
            'members' => $family->members->map(fn (Customer $member): array => [
                'id' => $member->id,
                'code' => $member->code,
                'name' => $member->name,
                'relationship' => $member->relationship?->value,
                'mobile' => $member->mobile,
                'archived_at' => $member->archived_at?->toIso8601String(),
            ])->values()->all(),
        ];
    }
}
