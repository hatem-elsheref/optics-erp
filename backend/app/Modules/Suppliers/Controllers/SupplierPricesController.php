<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Suppliers\Models\Supplier;
use App\Modules\Suppliers\Queries\SupplierPrices;
use App\Modules\Suppliers\Requests\SupplierPricesRequest;
use App\Modules\Suppliers\Resources\SupplierItemPriceResource;
use App\Modules\Suppliers\Resources\SupplierPriceResource;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;

final class SupplierPricesController extends Controller
{
    public function index(SupplierPricesRequest $request, Supplier $supplier, SupplierPrices $prices): JsonResponse
    {
        if ($request->byVariants()) {
            return response()->json(['data' => SupplierPriceResource::collection($prices->forVariants($supplier, $request->variantIds()))]);
        }

        $page = $prices->search($supplier, $request->validated('q'), (int) $request->validated('per_page', PageList::DEFAULT_SIZE));

        return PageList::response($page, SupplierItemPriceResource::class);
    }
}
