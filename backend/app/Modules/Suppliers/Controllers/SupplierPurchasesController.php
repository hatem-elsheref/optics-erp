<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Queries\SupplierPurchases;
use App\Modules\Suppliers\Requests\SupplierPurchasesRequest;
use App\Modules\Suppliers\Resources\PurchasedItemResource;
use App\Modules\Suppliers\Resources\PurchasedMonthResource;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;

final class SupplierPurchasesController extends Controller
{
    public function index(SupplierPurchasesRequest $request, Supplier $supplier, SupplierPurchases $purchases): JsonResponse
    {
        $perPage = (int) $request->validated('per_page', PageList::DEFAULT_SIZE);

        return $request->byItem()
            ? PageList::response($purchases->byItem($supplier, $request->range(), $perPage), PurchasedItemResource::class)
            : PageList::response($purchases->byMonth($supplier, $request->range(), $perPage), PurchasedMonthResource::class);
    }
}
