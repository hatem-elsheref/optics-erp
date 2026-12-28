<?php

declare(strict_types=1);

namespace App\Modules\Customers\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Customers\Actions\CreateCustomer;
use App\Modules\Customers\Actions\UpdateCustomer;
use App\Modules\Customers\Models\Customer;
use App\Modules\Customers\Queries\SearchCustomers;
use App\Modules\Customers\Queries\ShowCustomer;
use App\Modules\Customers\Requests\ListCustomersRequest;
use App\Modules\Customers\Requests\StoreCustomerRequest;
use App\Modules\Customers\Requests\UpdateCustomerRequest;
use App\Modules\Customers\Requests\ViewCustomerRequest;
use App\Modules\Customers\Resources\CustomerListResource;
use App\Modules\Customers\Resources\CustomerResource;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;

final class CustomerController extends Controller
{
    public function index(ListCustomersRequest $request, SearchCustomers $searchCustomers): JsonResponse
    {
        $page = $searchCustomers->handle($request->filters(), (int) $request->validated('per_page', PageList::DEFAULT_SIZE));

        return PageList::response($page, CustomerListResource::class);
    }

    public function show(ViewCustomerRequest $request, Customer $customer, ShowCustomer $showCustomer): JsonResponse
    {
        return response()->json(['data' => new CustomerResource($showCustomer->handle($customer))]);
    }

    public function store(StoreCustomerRequest $request, CreateCustomer $createCustomer, ShowCustomer $showCustomer): JsonResponse
    {
        $customer = $createCustomer->handle($request->customerData(), $request->user());

        return response()->json(['data' => new CustomerResource($showCustomer->handle($customer))], 201);
    }

    public function update(
        UpdateCustomerRequest $request,
        Customer $customer,
        UpdateCustomer $updateCustomer,
        ShowCustomer $showCustomer,
    ): JsonResponse {
        $customer = $updateCustomer->handle($customer, $request->customerData());

        return response()->json(['data' => new CustomerResource($showCustomer->handle($customer))]);
    }
}
