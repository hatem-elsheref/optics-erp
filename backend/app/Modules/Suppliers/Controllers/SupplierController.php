<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Suppliers\Actions\SaveSupplier;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Queries\ListSuppliers;
use App\Modules\Suppliers\Queries\ShowSupplier;
use App\Modules\Suppliers\Requests\ListSuppliersRequest;
use App\Modules\Suppliers\Requests\StoreSupplierRequest;
use App\Modules\Suppliers\Requests\UpdateSupplierRequest;
use App\Modules\Suppliers\Requests\ViewSupplierRequest;
use App\Modules\Suppliers\Resources\SupplierResource;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;

final class SupplierController extends Controller
{
    public function index(ListSuppliersRequest $request, ListSuppliers $listSuppliers): JsonResponse
    {
        $page = $listSuppliers->handle($request->filters(), (int) $request->validated('per_page', PageList::DEFAULT_SIZE));

        return PageList::response($page, SupplierResource::class);
    }

    public function show(ViewSupplierRequest $request, Supplier $supplier, ShowSupplier $show): JsonResponse
    {
        return response()->json(['data' => new SupplierResource($show->handle($supplier))]);
    }

    public function store(StoreSupplierRequest $request, SaveSupplier $save, ShowSupplier $show): JsonResponse
    {
        return response()->json(['data' => new SupplierResource($show->handle($save->handle($request->supplierData())))], 201);
    }

    public function update(UpdateSupplierRequest $request, Supplier $supplier, SaveSupplier $save, ShowSupplier $show): JsonResponse
    {
        return response()->json(['data' => new SupplierResource($show->handle($save->handle($request->supplierData(), $supplier)))]);
    }
}
