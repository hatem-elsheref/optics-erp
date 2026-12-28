<?php

declare(strict_types=1);

namespace App\Modules\Customers\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Customers\Actions\AddFamilyMember;
use App\Modules\Customers\Actions\RemoveFamilyMember;
use App\Modules\Customers\Actions\UpdateFamily;
use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Models\Family;
use App\Modules\Customers\Queries\ShowCustomer;
use App\Modules\Customers\Queries\ShowFamily;
use App\Modules\Customers\Requests\AddFamilyMemberRequest;
use App\Modules\Customers\Requests\RemoveFamilyMemberRequest;
use App\Modules\Customers\Requests\UpdateFamilyRequest;
use App\Modules\Customers\Resources\CustomerResource;
use App\Modules\Customers\Resources\FamilyResource;
use Illuminate\Http\JsonResponse;

final class FamilyController extends Controller
{
    /** Answers with the customer whose family it is, and in `meta.member_id` the member added. */
    public function addMember(
        AddFamilyMemberRequest $request,
        Customer $customer,
        AddFamilyMember $addFamilyMember,
        ShowCustomer $showCustomer,
    ): JsonResponse {
        $memberId = $addFamilyMember->handle($customer, $request->familyMemberData(), $request->user());

        return response()->json([
            'data' => new CustomerResource($showCustomer->handle($customer)),
            'meta' => ['member_id' => $memberId],
        ], 201);
    }

    public function update(UpdateFamilyRequest $request, Family $family, UpdateFamily $updateFamily, ShowFamily $showFamily): JsonResponse
    {
        $family = $updateFamily->handle($family, $request->familyData());

        return response()->json(['data' => new FamilyResource($showFamily->handle($family))]);
    }

    /** Answers with the family left, or null when it dissolved. */
    public function removeMember(
        RemoveFamilyMemberRequest $request,
        Family $family,
        Customer $customer,
        RemoveFamilyMember $removeFamilyMember,
        ShowFamily $showFamily,
    ): JsonResponse {
        $family = $removeFamilyMember->handle($family, $customer);

        return response()->json(['data' => $family === null ? null : new FamilyResource($showFamily->handle($family))]);
    }
}
