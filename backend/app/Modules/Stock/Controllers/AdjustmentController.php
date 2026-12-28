<?php

declare(strict_types=1);

namespace App\Modules\Stock\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Stock\Actions\RecordAdjustment;
use App\Modules\Stock\Queries\ListAdjustments;
use App\Modules\Stock\Queries\ShowAdjustment;
use App\Modules\Stock\Requests\StoreAdjustmentRequest;
use App\Modules\Stock\Requests\ViewStockRequest;
use App\Modules\Stock\Resources\AdjustmentListResource;
use App\Modules\Stock\Resources\AdjustmentResource;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;

final class AdjustmentController extends Controller
{
    public function index(ViewStockRequest $request, ListAdjustments $adjustments): JsonResponse
    {
        $page = $adjustments->handle((int) $request->validated('per_page', PageList::DEFAULT_SIZE));

        return PageList::response($page, AdjustmentListResource::class);
    }

    public function show(ViewStockRequest $request, string $adjustment, ShowAdjustment $showAdjustment): JsonResponse
    {
        return response()->json(['data' => new AdjustmentResource($showAdjustment->handle($adjustment, $request->user()))]);
    }

    public function store(
        StoreAdjustmentRequest $request,
        RecordAdjustment $recordAdjustment,
        ShowAdjustment $showAdjustment,
    ): JsonResponse {
        $adjustment = $recordAdjustment->handle($request->adjustmentData(), $request->user());

        return response()->json(['data' => new AdjustmentResource($showAdjustment->handle($adjustment->id, $request->user()))], 201);
    }
}
