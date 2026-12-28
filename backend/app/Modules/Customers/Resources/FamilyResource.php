<?php

declare(strict_types=1);

namespace App\Modules\Customers\Resources;

use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Models\Family;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A family with its members, archived ones included (shown greyed). Needs `members` loaded in display order
 * (ShowFamily, ShowCustomer).
 *
 * @property-read Family $resource
 */
final class FamilyResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $family = $this->resource;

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
                'mobile_verified' => $member->mobile_verified,
                'archived_at' => $member->archived_at?->toIso8601String(),
            ])->values()->all(),
        ];
    }
}
