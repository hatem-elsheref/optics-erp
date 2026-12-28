<?php

declare(strict_types=1);

namespace App\Modules\Customers\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Queries\LookupByPhone;
use App\Modules\Customers\Requests\LookupCustomerRequest;
use Illuminate\Http\JsonResponse;

/** The duplicate guard behind the new-customer form: who already has this number. */
final class CustomerLookupController extends Controller
{
    public function __invoke(LookupCustomerRequest $request, LookupByPhone $lookup): JsonResponse
    {
        return response()->json([
            'data' => $lookup->handle($request->phone())->map(fn (Customer $customer): array => [
                'id' => $customer->id,
                'code' => $customer->code,
                'name' => $customer->name,
                'family_id' => $customer->family_id,
                'archived_at' => $customer->archived_at?->toIso8601String(),
            ])->values()->all(),
        ]);
    }
}
