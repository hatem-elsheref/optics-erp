<?php

declare(strict_types=1);

namespace App\Modules\Customers\Resources;

use App\Modules\Customers\Models\Customer;
use App\Modules\Prescriptions\Resources\PrescriptionResource;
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
        $latest = $customer->latestPrescription;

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
            'family' => $customer->family === null ? null : (new FamilyResource($customer->family))->toArray($request),
            'last_exam_on' => $latest?->examined_on->toDateString(),
            'latest_prescription' => $latest === null ? null : PrescriptionResource::summary($latest, $request),
            'next_exam_due_on' => $customer->next_exam_due_on?->toDateString(),
            // Money owed, not cost: shown with customers.view.
            'balance' => $customer->balance,
            'opening_balance_set' => $customer->opening_balance_set,
            'created_branch' => ['id' => $customer->createdBranch->id, 'name' => $customer->createdBranch->name],
            'archived_at' => $customer->archived_at?->toIso8601String(),
            'created_at' => $customer->created_at?->toIso8601String(),
            'updated_at' => $customer->updated_at?->toIso8601String(),
        ];
    }
}
