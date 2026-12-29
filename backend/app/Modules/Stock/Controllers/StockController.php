<?php

declare(strict_types=1);

namespace App\Modules\Stock\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Models\ProductVariant;
use App\Modules\Stock\Actions\UpdateStockLevel;
use App\Modules\Stock\Queries\BranchStock;
use App\Modules\Stock\Queries\StockValuation;
use App\Modules\Stock\Queries\VariantMovements;
use App\Modules\Stock\Queries\VariantStock;
use App\Modules\Stock\Requests\ListMovementsRequest;
use App\Modules\Stock\Requests\ListStockRequest;
use App\Modules\Stock\Requests\UpdateStockLevelRequest;
use App\Modules\Stock\Requests\ViewStockRequest;
use App\Modules\Stock\Requests\ViewValuationRequest;
use App\Modules\Stock\Resources\MovementResource;
use App\Modules\Stock\Resources\StockLevelResource;
use App\Modules\Stock\Resources\VariantStockResource;
use App\Shared\Branching\CurrentBranch;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;

final class StockController extends Controller
{
    public function index(ListStockRequest $request, BranchStock $stock): JsonResponse
    {
        ['page' => $page, 'counts' => $counts] = $stock->handle(
            $request->filters(),
            (int) $request->validated('per_page', PageList::DEFAULT_SIZE),
        );

        return PageList::response($page, StockLevelResource::class, ['counts' => $counts]);
    }

    public function updateLevel(
        UpdateStockLevelRequest $request,
        ProductVariant $variant,
        UpdateStockLevel $updateStockLevel,
        CurrentBranch $branch,
    ): JsonResponse {
        $level = $updateStockLevel->handle($branch->id(), $variant->id, $request->levelData());

        return response()->json(['data' => ['variant_id' => $variant->id, ...$level]]);
    }

    public function variant(ViewStockRequest $request, ProductVariant $variant, VariantStock $stock): JsonResponse
    {
        return response()->json([
            'data' => VariantStockResource::collection($stock->handle($variant, $request->user())),
        ]);
    }

    public function movements(ListMovementsRequest $request, ProductVariant $variant, VariantMovements $movements): JsonResponse
    {
        $page = $movements->handle(
            $variant,
            $request->branchId(),
            $request->user(),
            (int) $request->validated('per_page', PageList::DEFAULT_SIZE),
        );

        return PageList::response($page, MovementResource::class);
    }

    public function valuation(ViewValuationRequest $request, StockValuation $valuation): JsonResponse
    {
        ['branches' => $branches, 'totals' => $totals] = $valuation->handle($request->user());

        return response()->json(['data' => $branches, 'meta' => ['totals' => $totals]]);
    }
}
