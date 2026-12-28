<?php

declare(strict_types=1);

namespace App\Modules\Customers\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Customers\Actions\ArchiveCustomer;
use App\Modules\Customers\Actions\RestoreCustomer;
use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Queries\ShowCustomer;
use App\Modules\Customers\Requests\ArchiveCustomerRequest;
use App\Modules\Customers\Resources\CustomerResource;
use Illuminate\Http\JsonResponse;

final class CustomerArchiveController extends Controller
{
    public function archive(ArchiveCustomerRequest $request, Customer $customer, ArchiveCustomer $archive, ShowCustomer $show): JsonResponse
    {
        return response()->json(['data' => new CustomerResource($show->handle($archive->handle($customer)))]);
    }

    public function restore(ArchiveCustomerRequest $request, Customer $customer, RestoreCustomer $restore, ShowCustomer $show): JsonResponse
    {
        return response()->json(['data' => new CustomerResource($show->handle($restore->handle($customer)))]);
    }
}
