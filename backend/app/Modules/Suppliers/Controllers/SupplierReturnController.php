<?php

declare(strict_types=1);

namespace App\Modules\Suppliers\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Suppliers\Actions\RecordSupplierReturn;
use App\Modules\Suppliers\Queries\ListReturns;
use App\Modules\Suppliers\Queries\ShowReturn;
use App\Modules\Suppliers\Requests\ListAccountDocumentsRequest;
use App\Modules\Suppliers\Requests\StoreReturnRequest;
use App\Modules\Suppliers\Requests\ViewSupplierDocumentRequest;
use App\Modules\Suppliers\Resources\ReturnResource;
use App\Shared\Http\PageList;
use Illuminate\Http\JsonResponse;

final class SupplierReturnController extends Controller
{
    public function index(ListAccountDocumentsRequest $request, ListReturns $list): JsonResponse
    {
        $page = $list->handle($request->filters(), (int) $request->validated('per_page', PageList::DEFAULT_SIZE));

        return PageList::response($page, ReturnResource::class);
    }

    public function show(ViewSupplierDocumentRequest $request, string $return, ShowReturn $show): JsonResponse
    {
        return response()->json(['data' => new ReturnResource($show->handle($return))]);
    }

    public function store(StoreReturnRequest $request, RecordSupplierReturn $record, ShowReturn $show): JsonResponse
    {
        $return = $record->handle($request->returnData(), $request->user());

        // 200 for a retry answered with the return its ref already recorded.
        return response()->json(['data' => new ReturnResource($show->handle($return->id))], $return->wasRecentlyCreated ? 201 : 200);
    }
}
